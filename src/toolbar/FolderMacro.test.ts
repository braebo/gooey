import { describe, expect, test } from 'vitest'

import { Gooey } from '../Gooey'

function panel(title: string) {
	const gooey = new Gooey({ title, storage: false })
	const folder = gooey.addFolder('glow')
	const gain = folder.addNumber('gain', 0, { min: 0, max: 10, step: 0.01 })
	const on = folder.addSwitch('on', false)
	const rest = folder.addFolder('everything else')
	const depth = rest.addNumber('depth', 1, { min: 0, max: 5, step: 0.01 })
	const untouched = folder.addNumber('untouched', 3, { min: 0, max: 10, step: 0.01 })
	const macro = folder.addMacro({ holdMs: 30 })
	return { gooey, folder, gain, on, depth, untouched, macro }
}

/** Captures look a as built, then gain 10 / on / depth 5 as look b. */
function captureBoth(p: ReturnType<typeof panel>) {
	p.macro.capture('a')
	p.gain.set(10)
	p.on.set(true)
	p.depth.set(5)
	p.macro.capture('b')
}

const press = (el: HTMLElement, type: string, init: PointerEventInit = {}) =>
	el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, ...init }))

describe('FolderMacro', () => {
	test('sits in the folder header, and a press on it does not toggle the folder', () => {
		const p = panel('macro header')
		expect(p.folder.elements.toolbar.container.contains(p.macro.element)).toBe(true)
		expect(p.macro.element.classList.contains('gooey-cancel')).toBe(true)

		const closed = p.folder.closed.value
		press(p.macro.elements.track, 'pointerdown')
		press(p.macro.elements.track, 'pointerup')
		p.macro.elements.track.click()
		expect(p.folder.closed.value).toBe(closed)
		p.gooey.dispose()
	})

	test('is empty until both looks are captured', () => {
		const p = panel('macro empty')
		expect(p.macro.isSet).toBe(false)
		expect(p.macro.element.classList.contains('gooey-macro-set')).toBe(false)
		expect(getComputedStyle(p.macro.elements.thumb).display).toBe('none')

		p.macro.capture('a')
		expect(p.macro.captured).toEqual({ a: true, b: false })
		expect(p.macro.isSet).toBe(false)
		// An empty macro moves nothing.
		p.macro.set(0.5)
		expect(p.gain.state.value).toBe(0)
		p.gooey.dispose()
	})

	test('maps only what differs between the looks, child folders included', () => {
		const p = panel('macro capture')
		captureBoth(p)
		expect(p.macro.isSet).toBe(true)
		expect(Object.keys(p.macro.mapping).sort()).toEqual([p.depth.id, p.gain.id, p.on.id].sort())
		// The inputs sit at look b, so that's where the thumb is.
		expect(p.macro.t).toBe(1)
		expect(getComputedStyle(p.macro.elements.thumb).display).toBe('block')
		p.gooey.dispose()
	})

	test('moving it sweeps the mapped inputs and leaves the rest alone', () => {
		const p = panel('macro sweep')
		captureBoth(p)

		p.macro.set(0.25)
		expect(p.gain.state.value).toBeCloseTo(2.5)
		expect(p.depth.state.value).toBeCloseTo(2)
		expect(p.on.state.value).toBe(false)
		expect(p.untouched.state.value).toBe(3)

		p.macro.set(0.75)
		expect(p.gain.state.value).toBeCloseTo(7.5)
		expect(p.on.state.value).toBe(true)

		p.macro.set(0)
		expect(p.gain.state.value).toBe(0)
		expect(p.depth.state.value).toBe(1)
		p.gooey.dispose()
	})

	test('a hand on a mapped input keeps its value and shows as drift until the macro moves', () => {
		const p = panel('macro drift')
		captureBoth(p)
		p.macro.set(0.5)
		expect(p.macro.drift).toEqual([])
		expect(p.macro.element.classList.contains('gooey-macro-drifted')).toBe(false)

		p.gain.set(9)
		expect(p.gain.state.value).toBe(9)
		expect(p.macro.t).toBe(0.5)
		expect(p.macro.drift).toEqual([p.gain.id])
		expect(p.macro.element.classList.contains('gooey-macro-drifted')).toBe(true)

		// An unmapped input is no drift.
		p.untouched.set(8)
		expect(p.macro.drift).toEqual([p.gain.id])

		p.macro.set(0.6)
		expect(p.gain.state.value).toBeCloseTo(6)
		expect(p.macro.element.classList.contains('gooey-macro-drifted')).toBe(false)
		p.gooey.dispose()
	})

	test('a preset carries the macro, and loading it writes no input the preset did not', () => {
		const p = panel('macro preset')
		captureBoth(p)
		p.macro.set(0.5)
		p.gain.set(9) // by hand, off the macro's line
		const preset = p.gooey.save('with macro')
		expect(preset.data.children.find(c => c.title === 'glow')?.macro).toEqual({
			t: 0.5,
			mapping: p.macro.save().mapping,
		})

		p.macro.set(0)
		p.gooey.load(preset)
		// The preset's own value, not the 5 the macro at 0.5 would set.
		expect(p.gain.state.value).toBe(9)
		expect(p.macro.t).toBe(0.5)
		expect(p.macro.drift).toEqual([p.gain.id])
		p.gooey.dispose()
	})

	test('a preset from before the macro existed leaves a captured one alone', () => {
		const p = panel('macro old preset')
		const before = p.gooey.save('before any macro')
		delete before.data.children.find(c => c.title === 'glow')!.macro

		captureBoth(p)
		const mapping = p.macro.save().mapping
		p.gooey.load(before)
		expect(p.gain.state.value).toBe(0)
		expect(p.macro.save().mapping).toEqual(mapping)
		p.gooey.dispose()
	})

	test('a preset saved while the macro was empty clears a captured one', () => {
		const p = panel('macro empty preset')
		const empty = p.gooey.save('macro still empty')
		expect(empty.data.children.find(c => c.title === 'glow')?.macro).toEqual({
			t: 0,
			mapping: {},
		})

		captureBoth(p)
		p.gooey.load(empty)
		expect(p.macro.isSet).toBe(false)
		expect(p.macro.captured).toEqual({ a: false, b: false })
		expect(p.macro.element.classList.contains('gooey-macro-set')).toBe(false)
		p.gooey.dispose()
	})

	test('two child folders with a same-titled input are both swept', () => {
		const gooey = new Gooey({ title: 'macro same titles', storage: false })
		const folder = gooey.addFolder('layers')
		const near = folder.addFolder('near').addNumber('speed', 0, { min: 0, max: 10, step: 0.01 })
		const far = folder.addFolder('far').addNumber('speed', 0, { min: 0, max: 10, step: 0.01 })
		const macro = folder.addMacro()

		macro.capture('a')
		near.set(4)
		far.set(8)
		macro.capture('b')
		expect(Object.keys(macro.mapping).sort()).toEqual([near.id, far.id].sort())

		macro.set(0.5)
		expect(near.state.value).toBeCloseTo(2)
		expect(far.state.value).toBeCloseTo(4)
		gooey.dispose()
	})

	test('a move is one undo step that puts the thumb and every mapped input back', async () => {
		const p = panel('macro undo')
		captureBoth(p)
		await Promise.resolve()
		const undo = p.gooey._undoManager
		const before = undo.stack.length

		p.macro.set(0.5)
		// Three inputs moved, one step.
		expect(undo.stack.length).toBe(before + 1)

		undo.undo()
		expect(p.macro.t).toBe(1)
		expect(p.gain.state.value).toBe(10)
		expect(p.depth.state.value).toBe(5)
		expect(p.on.state.value).toBe(true)
		// The replay recorded nothing.
		expect(undo.stack.length).toBe(before + 1)

		undo.redo()
		expect(p.macro.t).toBe(0.5)
		expect(p.gain.state.value).toBeCloseTo(5)
		expect(p.depth.state.value).toBeCloseTo(3)
		expect(p.gooey._undoManager.stack.length).toBe(before + 1)
		p.gooey.dispose()
	})

	test('two moves in one tick are two steps, and a hand on an input afterwards is its own', async () => {
		const p = panel('macro undo twice')
		captureBoth(p)
		await Promise.resolve()
		const undo = p.gooey._undoManager
		const before = undo.stack.length

		p.macro.set(0.2)
		p.macro.set(0.6)
		expect(undo.stack.length).toBe(before + 2)

		await Promise.resolve()
		p.gain.set(1)
		expect(undo.stack.length).toBe(before + 3)

		// Back through the hand, then each move, in order.
		undo.undo()
		expect(p.gain.state.value).toBeCloseTo(6)
		undo.undo()
		expect(p.macro.t).toBe(0.2)
		expect(p.gain.state.value).toBeCloseTo(2)
		undo.undo()
		expect(p.macro.t).toBe(1)
		expect(p.gain.state.value).toBe(10)
		p.gooey.dispose()
	})

	test('undoing a move brings back a value a hand had set before it', async () => {
		const p = panel('macro undo drift')
		captureBoth(p)
		p.macro.set(0.5)
		await Promise.resolve()
		p.gain.set(9) // by hand, off the macro's line
		await Promise.resolve()

		p.macro.set(0.6)
		expect(p.gain.state.value).toBeCloseTo(6)
		p.gooey._undoManager.undo()
		expect(p.gain.state.value).toBe(9)
		expect(p.macro.t).toBe(0.5)
		expect(p.macro.drift).toEqual([p.gain.id])
		p.gooey.dispose()
	})

	test('a move that changes nothing records no step', async () => {
		const p = panel('macro undo no-op')
		captureBoth(p)
		await Promise.resolve()
		const undo = p.gooey._undoManager
		const before = undo.stack.length

		p.macro.set(1) // already there
		expect(undo.stack.length).toBe(before)

		// An empty macro shows no thumb and moves no input, so moving it is nothing to undo.
		const empty = panel('macro undo empty')
		const emptyBefore = empty.gooey._undoManager.stack.length
		empty.macro.set(0.5)
		empty.macro.capture('a')
		empty.macro.set(0.7)
		expect(empty.gooey._undoManager.stack.length).toBe(emptyBefore)
		empty.gooey.dispose()
		p.gooey.dispose()
	})

	test('a jump to a cap is one undo step', async () => {
		const p = panel('macro undo cap')
		captureBoth(p)
		await Promise.resolve()
		const undo = p.gooey._undoManager
		const before = undo.stack.length

		press(p.macro.elements.a, 'pointerdown')
		press(p.macro.elements.a, 'pointerup')
		expect(p.macro.t).toBe(0)
		expect(undo.stack.length).toBe(before + 1)
		undo.undo()
		expect(p.macro.t).toBe(1)
		expect(p.gain.state.value).toBe(10)
		p.gooey.dispose()
	})

	test('an onChange that throws does not swallow the moves after it', async () => {
		const gooey = new Gooey({ title: 'macro undo throws', storage: false })
		const folder = gooey.addFolder('glow')
		const gain = folder.addNumber('gain', 0, { min: 0, max: 10, step: 0.01 })
		let boom = false
		const macro = folder.addMacro({
			onChange: () => {
				if (boom) throw new Error('boom')
			},
		})
		macro.capture('a')
		gain.set(10)
		macro.capture('b')
		await Promise.resolve()
		const undo = gooey._undoManager
		const before = undo.stack.length

		boom = true
		expect(() => macro.set(0.5)).toThrow('boom')
		boom = false
		// The move that threw still happened, and is its own step; so is the next one.
		expect(undo.stack.length).toBe(before + 1)
		macro.set(0.2)
		expect(undo.stack.length).toBe(before + 2)
		undo.undo()
		expect(gain.state.value).toBeCloseTo(5)
		gooey.dispose()
	})

	test("undoing a replaced macro's step puts the inputs back and leaves the dead macro alone", async () => {
		const gooey = new Gooey({ title: 'macro undo replaced', storage: false })
		const folder = gooey.addFolder('glow')
		const gain = folder.addNumber('gain', 0, { min: 0, max: 10, step: 0.01 })
		let calls = 0
		const first = folder.addMacro({ onChange: () => calls++ })
		first.capture('a')
		gain.set(10)
		first.capture('b')
		await Promise.resolve()
		first.set(0.5)

		folder.addMacro()
		const seen = calls
		gooey._undoManager.undo()
		expect(gain.state.value).toBe(10)
		expect(calls).toBe(seen)
		expect(first.t).toBe(0.5)
		gooey.dispose()
	})

	test('a cancelled drag is still one undo step', async () => {
		const p = panel('macro undo cancel')
		captureBoth(p)
		await Promise.resolve()
		p.folder.open?.()
		const { track } = p.macro.elements
		const r = track.getBoundingClientRect()
		expect(r.width).toBeGreaterThan(0)
		const undo = p.gooey._undoManager
		const before = undo.stack.length

		press(track, 'pointerdown', { clientX: r.left + r.width * 0.5, pointerId: 1 })
		// A second finger landing mid-drag doesn't restart it.
		press(track, 'pointerdown', { clientX: r.left + r.width * 0.5, pointerId: 2 })
		press(track, 'pointermove', { clientX: r.left + r.width * 0.3, pointerId: 1 })
		press(track, 'pointercancel', { pointerId: 1 })
		expect(undo.stack.length).toBe(before + 1)
		undo.undo()
		expect(p.macro.t).toBe(1)

		// The sweep closed: the next move records on its own.
		p.macro.set(0.9)
		expect(undo.stack.length).toBe(before + 1)
		expect(undo.pointer).toBe(before)
		p.gooey.dispose()
	})

	test('a macro in a folder that is not undoable records no step', async () => {
		const gooey = new Gooey({ title: 'macro undo off', storage: false })
		const folder = gooey.addFolder('quiet', { undoable: false })
		const gain = folder.addFolder('inner').addNumber('gain', 0, { min: 0, max: 10, step: 0.01 })
		const macro = folder.addMacro()
		macro.capture('a')
		gain.set(10)
		macro.capture('b')
		await Promise.resolve()

		macro.set(0.5)
		expect(gain.state.value).toBeCloseTo(5)
		expect(gooey._undoManager.stack.length).toBe(0)
		gooey.dispose()
	})

	test('a whole drag is one undo step', async () => {
		const p = panel('macro undo drag')
		captureBoth(p)
		await Promise.resolve()
		p.folder.open?.()
		const { track } = p.macro.elements
		const r = track.getBoundingClientRect()
		expect(r.width).toBeGreaterThan(0)
		const undo = p.gooey._undoManager
		const before = undo.stack.length

		press(track, 'pointerdown', { clientX: r.left + r.width * 0.8, pointerId: 1 })
		press(track, 'pointermove', { clientX: r.left + r.width * 0.6, pointerId: 1 })
		press(track, 'pointermove', { clientX: r.left + r.width * 0.4, pointerId: 1 })
		// Nothing until the hand lets go.
		expect(undo.stack.length).toBe(before)
		press(track, 'pointerup', { pointerId: 1 })
		expect(undo.stack.length).toBe(before + 1)
		expect(p.macro.t).toBeCloseTo(0.4, 1)

		undo.undo()
		expect(p.macro.t).toBe(1)
		expect(p.gain.state.value).toBe(10)
		expect(p.on.state.value).toBe(true)

		// A press and release that goes nowhere is no step: the undone drag is still there to redo.
		press(track, 'pointerdown', { clientX: r.right, pointerId: 1 })
		press(track, 'pointerup', { pointerId: 1 })
		undo.redo()
		expect(p.macro.t).toBeCloseTo(0.4, 1)
		p.gooey.dispose()
	})

	test('a press on an empty cap captures, on a set cap jumps there', () => {
		const p = panel('macro caps')
		const { a, b } = p.macro.elements

		press(a, 'pointerdown')
		press(a, 'pointerup')
		expect(p.macro.captured.a).toBe(true)
		expect(a.classList.contains('gooey-macro-captured')).toBe(true)

		p.gain.set(10)
		press(b, 'pointerdown')
		press(b, 'pointerup')
		expect(p.macro.isSet).toBe(true)

		press(a, 'pointerdown')
		press(a, 'pointerup')
		expect(p.macro.t).toBe(0)
		expect(p.gain.state.value).toBe(0)
		// A plain press kept look a.
		expect(p.macro.mapping[p.gain.id]).toEqual([0, 10])
		p.gooey.dispose()
	})

	test('alt-press or a held press on a set cap captures it again', async () => {
		const p = panel('macro recapture')
		captureBoth(p)
		const { a, b } = p.macro.elements

		p.gain.set(4)
		press(b, 'pointerdown', { altKey: true })
		press(b, 'pointerup', { altKey: true })
		expect(p.macro.mapping[p.gain.id]).toEqual([0, 4])

		p.gain.set(2)
		press(a, 'pointerdown')
		await new Promise(r => setTimeout(r, 80))
		press(a, 'pointerup')
		expect(p.macro.mapping[p.gain.id]).toEqual([2, 4])
		// The held press captured; its release did not also jump.
		expect(p.gain.state.value).toBe(2)
		p.gooey.dispose()
	})

	test('dragging the track moves the thumb', () => {
		const p = panel('macro drag')
		captureBoth(p)
		p.folder.open?.()
		const { track } = p.macro.elements
		const r = track.getBoundingClientRect()
		if (r.width === 0) return // the header isn't laid out in this run; the sweep is pinned above

		press(track, 'pointerdown', { clientX: r.left + r.width * 0.5, pointerId: 1 })
		expect(p.macro.t).toBeCloseTo(0.5, 1)
		press(track, 'pointermove', { clientX: r.left + r.width * 0.25, pointerId: 1 })
		expect(p.macro.t).toBeCloseTo(0.25, 1)
		press(track, 'pointerup', { pointerId: 1 })
		press(track, 'pointermove', { clientX: r.right, pointerId: 1 })
		expect(p.macro.t).toBeCloseTo(0.25, 1)
		p.gooey.dispose()
	})

	test('adding a second macro replaces the first, and dispose removes it', () => {
		const p = panel('macro replace')
		const first = p.macro
		const second = p.folder.addMacro()
		expect(p.folder.macro).toBe(second)
		expect(first.element.isConnected).toBe(false)
		expect(p.folder.elements.toolbar.container.querySelectorAll('.gooey-macro').length).toBe(1)
		second.dispose()
		expect(second.element.isConnected).toBe(false)
		p.gooey.dispose()
	})
})
