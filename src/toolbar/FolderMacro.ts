import type { MacroMapping, MacroState, MacroValue } from '../inputs/macro'
import type { ValidInput } from '../inputs/Input'
import type { UndoStep } from '../UndoManager'
import type { Folder } from '../Folder'

import { captureMacro, macroAt, macroDrift, macroIsSet, macroValuesEqual } from '../inputs/macro'
import { styled } from '../shared/decorators/styled'
import { isColor } from '../shared/color/color'
import { create } from '../shared/create'

export interface FolderMacroConfig {
	/** A saved macro to start from. */
	state?: MacroState
	/** Runs when the thumb moves or a look is captured. */
	onChange?: (state: MacroState, macro: FolderMacro) => void
	/** How long a press on a set end is held before it captures again, in ms. @default 500 */
	holdMs?: number
}

type End = 'a' | 'b'
type Look = Record<string, MacroValue>
/** Where the thumb sat and what the mapped inputs held: the two sides of a sweep's undo step. */
type Moment = { t: number; values: Look }

/**
 * One slider in a folder's header that sweeps the folder's inputs (its child folders' too)
 * between two captured looks.  Each end of the track is a cap: a press on an empty cap captures
 * the inputs as they stand; a press on a set cap jumps the thumb there; a held press or an
 * alt-click captures again.
 *
 * It sits in the header so a closed folder still shows it.  It isn't an {@link Input}: it has no
 * row, and its state is saved on the folder's preset, so loading a preset restores where the
 * thumb was and what it maps without writing any input.  The inputs stay the truth: move one by
 * hand and it keeps that value until the macro moves again, and the thumb goes hollow to say it
 * no longer describes the look.
 *
 * Moving the macro sets many inputs at once and records one undo step: a whole drag is one, and
 * so is a jump to a cap or a call to {@link set}.  Undo puts the thumb and every mapped input
 * back where they were before it, a hand-moved one included.  Code that calls `set` every frame
 * records a step every frame, as an input's own `set` does.
 */
@styled
export class FolderMacro {
	readonly folder: Folder
	readonly element: HTMLElement
	readonly elements: { a: HTMLElement; b: HTMLElement; track: HTMLElement; thumb: HTMLElement }

	#t = 0
	#mapping: MacroMapping = {}
	/** The looks as captured.  Only a look captured this session is whole; a loaded one holds the mapped keys alone. */
	#looks: { a: Look | null; b: Look | null } = { a: null, b: null }
	#applying = false
	/** The moment a sweep began, while one is under way. */
	#sweep: Moment | null = null
	#disposed = false
	#unsubs: Array<() => void> = []
	#cleanup: Array<() => void> = []
	#holdTimer: ReturnType<typeof setTimeout> | undefined
	#held = false
	#onChange: FolderMacroConfig['onChange']
	#holdMs: number

	constructor(folder: Folder, config: FolderMacroConfig = {}) {
		this.folder = folder
		this.#onChange = config.onChange
		this.#holdMs = config.holdMs ?? 500

		// `gooey-cancel` on the container keeps every press inside it from toggling the folder.
		this.element = create('div', { classes: ['gooey-macro', 'gooey-cancel'] })
		folder.elements.toolbar.container.prepend(this.element)

		const a = create('div', {
			parent: this.element,
			classes: ['gooey-macro-cap', 'gooey-macro-a'],
		})
		const track = create('div', { parent: this.element, classes: ['gooey-macro-track'] })
		const thumb = create('div', { parent: track, classes: ['gooey-macro-thumb'] })
		const b = create('div', {
			parent: this.element,
			classes: ['gooey-macro-cap', 'gooey-macro-b'],
		})
		this.elements = { a, b, track, thumb }

		this.#listenCap(a, 'a')
		this.#listenCap(b, 'b')
		this.#listenTrack()

		// A click that reaches the header would toggle the folder.
		const stop = (e: Event) => e.stopPropagation()
		this.element.addEventListener('click', stop)
		this.#cleanup.push(() => this.element.removeEventListener('click', stop))

		if (config.state) this.load(config.state)
		else this.refresh()
	}

	/** Where the thumb sits, `0..1`. */
	get t(): number {
		return this.#t
	}

	get mapping(): Readonly<MacroMapping> {
		return this.#mapping
	}

	/** Whether both looks are captured and differ, so there is something to sweep. */
	get isSet(): boolean {
		return macroIsSet(this.#mapping)
	}

	/** Which ends hold a captured look. */
	get captured(): { a: boolean; b: boolean } {
		return { a: !!this.#looks.a, b: !!this.#looks.b }
	}

	/** The mapped inputs a hand has moved since the macro last set them. */
	get drift(): string[] {
		if (!this.isSet) return []
		return macroDrift(this.#mapping, this.#t, this.look(), key => this.#epsilon(key))
	}

	/** Moves the thumb to `t` and sets every mapped input to its value there. */
	set(t: number): this {
		// Outside a drag, this one move is the whole sweep.
		const alone = !this.#sweep
		if (alone) this.#beginSweep()
		try {
			this.#t = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0
			if (this.isSet) this.#write(macroAt(this.#mapping, this.#t))
			this.refresh()
			this.#onChange?.(this.save(), this)
		} finally {
			// An input or an `onChange` that throws must not leave the sweep open, or every
			// later move would fold into it and record nothing.
			if (alone) this.#endSweep()
		}
		return this
	}

	/** Captures the inputs as they stand as one end's look. */
	capture(end: End): this {
		this.#looks[end] = this.look()
		const { a, b } = this.#looks
		if (a && b) {
			this.#mapping = captureMacro(a, b)
			// The inputs now sit at this end's look, so that's where the thumb belongs.
			this.#t = end === 'a' ? 0 : 1
			this.#watch()
		}
		this.refresh()
		this.#onChange?.(this.save(), this)
		return this
	}

	/** Forgets both looks. */
	clear(): this {
		this.#looks = { a: null, b: null }
		this.#mapping = {}
		this.#t = 0
		this.#watch()
		this.refresh()
		this.#onChange?.(this.save(), this)
		return this
	}

	/** The folder's inputs as they stand, keyed by input id: the values a macro can carry. */
	look(): Look {
		const look: Look = {}
		for (const [id, input] of this.#inputs()) {
			if (!input.opts.saveable) continue
			const v = toMacroValue((input.state as { value: unknown }).value)
			if (v !== undefined) look[id] = v
		}
		return look
	}

	save(): MacroState {
		return { t: this.#t, mapping: structuredClone(this.#mapping) as MacroMapping }
	}

	/** Restores a saved macro.  Writes no input. */
	load(state: MacroState): this {
		this.#mapping = structuredClone(state.mapping ?? {}) as MacroMapping
		this.#t = Number.isFinite(state.t) ? Math.min(1, Math.max(0, state.t)) : 0
		if (macroIsSet(this.#mapping)) {
			this.#looks = { a: macroAt(this.#mapping, 0), b: macroAt(this.#mapping, 1) }
		} else {
			this.#looks = { a: null, b: null }
		}
		this.#watch()
		this.refresh()
		return this
	}

	/** Redraws the caps, the track and the thumb from the current state. */
	refresh(): this {
		const set = this.isSet
		this.element.classList.toggle('gooey-macro-set', set)
		this.element.classList.toggle('gooey-macro-drifted', set && this.drift.length > 0)
		this.elements.a.classList.toggle('gooey-macro-captured', !!this.#looks.a)
		this.elements.b.classList.toggle('gooey-macro-captured', !!this.#looks.b)
		this.elements.thumb.style.left = `${this.#t * 100}%`
		return this
	}

	dispose(): void {
		this.#disposed = true
		clearTimeout(this.#holdTimer)
		for (const off of this.#unsubs) off()
		for (const off of this.#cleanup) off()
		this.#unsubs = []
		this.#cleanup = []
		this.element.remove()
	}

	/**
	 * Every input of the folder and its child folders, by id.  Walked folder by folder and not
	 * through `folder.allInputs`, which merges by title and so keeps one of two same-titled
	 * inputs in different child folders.
	 */
	#inputs(): Map<string, ValidInput> {
		const byId = new Map<string, ValidInput>()
		for (const folder of [this.folder, ...this.folder.allChildren]) {
			for (const input of folder.inputs.values()) byId.set(input.id, input)
		}
		return byId
	}

	/** An input rounds to its step, so half a step either way is still where the macro put it. */
	#epsilon(key: string): number {
		const step = (this.#inputs().get(key)?.opts as { step?: unknown } | undefined)?.step
		return typeof step === 'number' && step > 0 ? step / 2 + 1e-9 : 1e-6
	}

	/** The thumb and the mapped inputs as they stand. */
	#moment(): Moment {
		const look = this.look()
		const values: Look = {}
		for (const key of Object.keys(this.#mapping)) {
			if (key in look) values[key] = look[key]
		}
		return { t: this.#t, values }
	}

	#beginSweep(): void {
		this.#sweep = this.#moment()
	}

	/** Records the sweep as one undo step, unless nothing moved or the folder records none. */
	#endSweep(): void {
		const from = this.#sweep
		this.#sweep = null
		// An unset macro shows no thumb and moves no input, so its `t` alone is nothing to undo.
		if (!from || !this.isSet || !this.folder.isUndoable) return
		const to = this.#moment()
		const moved =
			from.t !== to.t ||
			Object.keys(to.values).some(
				key => !(key in from.values) || !macroValuesEqual(from.values[key], to.values[key]),
			)
		if (!moved) return
		// `record`, not `commit`: the sweep's own writes are still holding commits off.
		this.folder.gooey?._undoManager.record({
			from,
			to,
			setter: moment => this.#restore(moment),
		} satisfies UndoStep<Moment>)
	}

	/**
	 * Puts the thumb and the mapped inputs back to a moment: a sweep's undo or redo.  A step can
	 * outlive its macro (a second `addMacro` replaces it); then the inputs still go back, and the
	 * dead macro's thumb and `onChange` are left alone, so it can't overwrite what the new one saved.
	 */
	#restore(moment: Moment): void {
		this.#write(moment.values)
		if (this.#disposed) return
		this.#t = moment.t
		this.refresh()
		this.#onChange?.(this.save(), this)
	}

	/** Sets each input to its value in `want`, as one silent batch. */
	#write(want: Look): void {
		const inputs = this.#inputs()
		const write = () => {
			for (const key of Object.keys(want)) {
				const input = inputs.get(key)
				if (!input) continue
				const now = toMacroValue((input.state as { value: unknown }).value)
				if (now !== undefined && macroValuesEqual(now, want[key])) continue
				;(input as { set: (v: unknown) => unknown }).set(want[key])
			}
		}
		const undo = this.folder.gooey?._undoManager
		this.#applying = true
		try {
			// The inputs' own commits are dropped; the sweep records its one step when it ends.
			undo ? undo.silently(write) : write()
		} finally {
			this.#applying = false
		}
	}

	/** Watches the mapped inputs so a hand on one shows as drift. */
	#watch(): void {
		for (const off of this.#unsubs) off()
		this.#unsubs = []
		const inputs = this.#inputs()
		for (const key of Object.keys(this.#mapping)) {
			const state = inputs.get(key)?.state as
				| { subscribe?: (cb: () => void) => () => void }
				| undefined
			const off = state?.subscribe?.(() => {
				if (!this.#applying) this.refresh()
			})
			if (typeof off === 'function') this.#unsubs.push(off)
		}
	}

	#listenCap(el: HTMLElement, end: End): void {
		const down = (e: PointerEvent) => {
			if (e.button !== 0) return
			this.#held = false
			clearTimeout(this.#holdTimer)
			if (e.altKey || !this.#looks[end]) return
			this.#holdTimer = setTimeout(() => {
				this.#held = true
				this.capture(end)
			}, this.#holdMs)
		}
		const up = (e: PointerEvent) => {
			if (e.button !== 0) return
			clearTimeout(this.#holdTimer)
			if (this.#held) {
				this.#held = false
				return
			}
			if (e.altKey || !this.#looks[end]) this.capture(end)
			else if (this.isSet) this.set(end === 'a' ? 0 : 1)
		}
		const leave = () => clearTimeout(this.#holdTimer)
		el.addEventListener('pointerdown', down)
		el.addEventListener('pointerup', up)
		el.addEventListener('pointerleave', leave)
		this.#cleanup.push(() => {
			el.removeEventListener('pointerdown', down)
			el.removeEventListener('pointerup', up)
			el.removeEventListener('pointerleave', leave)
		})
	}

	#listenTrack(): void {
		const { track } = this.elements
		const at = (e: PointerEvent) => {
			const r = track.getBoundingClientRect()
			return r.width > 0 ? (e.clientX - r.left) / r.width : 0
		}
		let dragging = false
		const down = (e: PointerEvent) => {
			// A second finger mid-drag would restart the sweep and lose where it began.
			if (e.button !== 0 || !this.isSet || dragging) return
			dragging = true
			this.#beginSweep()
			// A synthetic pointer has no active id to capture; the drag still works without it.
			try {
				track.setPointerCapture(e.pointerId)
			} catch {}
			this.set(at(e))
		}
		const move = (e: PointerEvent) => {
			if (dragging) this.set(at(e))
		}
		const up = (e: PointerEvent) => {
			if (dragging) this.#endSweep()
			dragging = false
			if (track.hasPointerCapture(e.pointerId)) track.releasePointerCapture(e.pointerId)
		}
		track.addEventListener('pointerdown', down)
		track.addEventListener('pointermove', move)
		track.addEventListener('pointerup', up)
		track.addEventListener('pointercancel', up)
		this.#cleanup.push(() => {
			track.removeEventListener('pointerdown', down)
			track.removeEventListener('pointermove', move)
			track.removeEventListener('pointerup', up)
			track.removeEventListener('pointercancel', up)
		})
	}

	static style = /*css*/ `
		.gooey-macro {
			--gooey-macro_color: var(--gooey-theme-a);

			flex: 1 1 auto;
			min-width: 3rem;
			height: 100%;
			/* The toolbar overlays the header's right three quarters, so the track starts clear of a
			   title about eleven characters long. */
			margin-left: var(--gooey-macro_inset, 18%);

			display: flex;
			align-items: center;
			gap: 0.3rem;

			pointer-events: auto;
			cursor: default;
			touch-action: none;
		}

		.gooey-macro-cap {
			flex: none;
			box-sizing: border-box;
			width: 0.55rem;
			height: 0.55rem;

			border: 1px solid var(--gooey-macro_color);
			border-radius: 50%;
			opacity: 0.6;
			cursor: pointer;

			transition: opacity 0.15s, background 0.15s;

			&:hover { opacity: 1; }
			&.gooey-macro-captured { background: var(--gooey-macro_color); }
		}

		.gooey-macro-track {
			position: relative;
			flex: 1 1 auto;
			height: 0.3rem;

			border-radius: 0.3rem;
			border: 1px dashed color-mix(in sRGB, var(--gooey-macro_color) 45%, transparent);
			box-sizing: border-box;
		}

		.gooey-macro-thumb {
			display: none;
			position: absolute;
			top: 50%;
			box-sizing: border-box;
			width: 0.7rem;
			height: 0.7rem;

			background: var(--gooey-macro_color);
			border: 1.5px solid var(--gooey-macro_color);
			border-radius: 50%;
			transform: translate(-50%, -50%);
			pointer-events: none;
		}

		.gooey-macro-set {
			.gooey-macro-track {
				border-style: solid;
				background: color-mix(in sRGB, var(--gooey-macro_color) 25%, transparent);
				cursor: ew-resize;
			}
			.gooey-macro-thumb { display: block; }
		}

		.gooey-macro-drifted .gooey-macro-thumb {
			background: var(--gooey-bg-a, #000);
		}
	`
}

/** What a macro can carry of an input's value: a colour as its hex, a number list as a copy. */
function toMacroValue(v: unknown): MacroValue | undefined {
	if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v
	if (v === null) return null
	if (Array.isArray(v)) return v.every(n => typeof n === 'number') ? [...v] : undefined
	if (typeof v === 'object' && isColor(v)) return v.hex8String
	return undefined
}
