import { BROWSER, DEV } from 'esm-env'

import type {
	Input,
	InputOptions,
	InputPreset,
	InputType,
	ValidInput,
	ValidInputValue,
} from './inputs/Input'
import type { ColorFormat } from './shared/color/types/colorFormat'
import type { ColorValue } from './shared/color/color'
import type { LabeledOption, Option } from './controllers/Select'
import type { Color } from './shared/color/color'
import type { ColorString } from './shared/color/types/strings'
import type { ToolbarButtonConfig } from './svg/ToolbarButton'
import type { MacroState } from './inputs/macro'
import type { GooeyOptions, GooeyPreset } from './Gooey'
import type { Tooltip } from './shared/Tooltip'

import { InputSwitch, type SwitchInputOptions } from './inputs/InputSwitch'
import { InputButton, type ButtonInputOptions } from './inputs/InputButton'
import { InputSelect, type SelectInputOptions } from './inputs/InputSelect'
import { InputNumber, type NumberInputOptions } from './inputs/InputNumber'
import { InputColor, type ColorInputOptions } from './inputs/InputColor'
import { InputArray, type ArrayInputOptions } from './inputs/InputArray'
import { InputText, type TextInputOptions } from './inputs/InputText'
import { InputElement, type ElementInputOptions, type ElementContent } from './inputs/InputElement'
import {
	InputBezier,
	type BezierInputOptions,
	type BezierString,
	type BezierValue,
} from './inputs/InputBezier'
import {
	InputGradient,
	type GradientInputOptions,
	type GradientStopLike,
	type GradientValue,
} from './inputs/InputGradient'
import {
	InputButtonGrid,
	type ButtonGridInputOptions,
	type ButtonGridArrays,
} from './inputs/InputButtonGrid'

import { animateConnector, createFolderConnector, createFolderSvg } from './svg/createFolderSVG'
import { isColor, isColorFormat } from './shared/color/color'
import { composedPathContains } from './shared/cancelClassFound'
import { state, type State } from './shared/state'
import { isLabeledOption } from './controllers/Select'
import { EventManager } from './shared/EventManager'
import { ToolbarButton } from './svg/ToolbarButton'
import { FolderMacro, type FolderMacroConfig } from './toolbar/FolderMacro'
import { Search } from './toolbar/Search'
import { titleText } from './shared/titleText'
import { create } from './shared/create'
import { select } from './shared/select'
import { Logger } from './shared/logger'
import { nanoid } from './shared/nanoid'
import { isObject } from './shared/is'
import { defer } from './shared/defer'
import { toFn } from './shared/toFn'
import { dim, r } from './shared/l'
import { Gooey } from './Gooey'

//#region Types ··················································································¬

/**
 * The input a string that isn't a {@link ColorFormat} literal resolves to.  A string literal
 * like `'hello'` is known to be text, but a wide `string` is only known at runtime, where a color
 * string like `'#ff0000'` builds an {@link InputColor} — so its input is either.
 */
export type InferStringInput<T extends string> = string extends T
	? InputText | InputColor
	: InputText

/**
 * The value type of an array's items, for the input it builds.  {@link Folder.addMany|`addMany`}
 * and {@link Folder.bindMany|`bindMany`} infer their target `const`, so an inline string keeps
 * the literal that tells a color from text; the same inference makes an inline array a readonly
 * tuple of literals, whose items {@link Widen} back to what a mutable array holds (`[1, 2]` holds
 * numbers, as it does for {@link Folder.add|`add`}).  An array declared `T[]` or `readonly T[]`
 * keeps its item type; a declared `as const` tuple reads as inline and widens too.
 */
type ItemValue<TArray extends readonly unknown[], TItem> = TArray extends unknown[]
	? TItem
	: number extends TArray['length']
		? TItem
		: Widen<TItem>

/**
 * The value type of a `{ value, options }` select: its labeled options' values, or its value and
 * plain options.  With no options, the value alone.
 */
type SelectValue<V, O extends readonly unknown[]> = [O[number]] extends [never]
	? ItemValue<O, V>
	: O extends readonly LabeledOption<unknown>[]
		? ItemValue<O, O[number]['value']>
		: ItemValue<O, V | O[number]>

/** A `const`-inferred type as plain inference would have it: literals widened, arrays mutable. */
type Widen<T> = T extends string
	? string
	: T extends number
		? number
		: T extends boolean
			? boolean
			: T extends (...args: any[]) => any
				? T
				: T extends readonly (infer U)[]
					? Widen<U>[]
					: T extends object
						? { -readonly [K in keyof T]: Widen<T[K]> }
						: T

/**
 * Resolves the provided value to the corresponding {@link InputOptions} type associated with the type
 * based on what type of {@link InputOptions.value|`value`} property it expects.
 */
export type InferOptions<T> = T extends number
	? NumberInputOptions
	: T extends boolean
		? SwitchInputOptions
		: T extends ColorFormat
			? ColorInputOptions
			: T extends string
				? TextInputOptions
				: T extends LabeledOption<infer U>[]
					? SelectInputOptions<U>
					: T extends { value: infer V; options: Array<infer V> }
						? SelectInputOptions<V>
						: T extends Option<infer U>
							? SelectInputOptions<U>
							: T extends Array<infer U>
								? ArrayInputOptions<U>
								: T extends () => void
									? ButtonInputOptions
									: InputOptions

/**
 * Resolves any provided value to the corresponding {@link ValidInput} associated with the type.
 */
export type InferInput<TValueType> = TValueType extends number
	? InputNumber
	: TValueType extends boolean
		? InputSwitch
		: TValueType extends ColorFormat
			? InputColor
			: TValueType extends string
				? InferStringInput<TValueType>
				: TValueType extends () => void
					? InputButton
					: TValueType extends LabeledOption<infer U>[]
						? InputSelect<U>
						: TValueType extends { value: infer V; options: Array<infer V> }
							? InputSelect<V>
							: TValueType extends Option<infer U>
								? InputSelect<U>
								: TValueType extends Array<infer U>
									? InputArray<U>
									: ValidInput

/**
 * Resolves a target object to a type that represents the same structure, but with all values
 * replaced with the corresponding input options type accepted by the input type that would be
 * @template TTarget - The target object being used to generate inputs.
 * @example
 * ```typescript
 * const target = {
 *   foo: 5,
 *   bar: 'baz',
 * }
 *
 * type TargetOptions = InferTargetOptions<typeof target>
 * //   ^?
 * {
 *   foo: NumberInputOptions,
 *   bar: TextInputOptions,
 * }
 * ```
 */
export type InferTargetOptions<TTarget> = {
	[K in keyof TTarget]?: TTarget[K] extends readonly LabeledOption<infer U>[]
		? Partial<SelectInputOptions<ItemValue<TTarget[K], U>>>
		: TTarget[K] extends LabeledOption<infer U>
			? Partial<SelectInputOptions<U>>
			: TTarget[K] extends { value: infer V; options: infer O extends readonly unknown[] }
				? Partial<SelectInputOptions<SelectValue<V, O>>>
				: TTarget[K] extends readonly (infer U)[]
					? Partial<ArrayInputOptions<ItemValue<TTarget[K], U>>>
					: TTarget[K] extends Function
						? Partial<ButtonInputOptions>
						: TTarget[K] extends ColorFormat
							? Partial<ColorInputOptions>
							: TTarget[K] extends object
								? InferTargetOptions<TTarget[K]> & {
										folderOptions?: Partial<FolderOptions>
									}
								: Partial<InferOptions<TTarget[K]>>
}

/**
 * Recursively resolves a target object into a flat array of all keys at all depths.
 * @template TTarget - The target object being used to generate inputs.
 */
export type InferTargetKeys<TTarget> = TTarget extends object
	? {
			[K in keyof TTarget]:
				| K
				| InferTargetKeys<
						// Circular reference guard.
						Exclude<TTarget[K], TTarget>
				  >
		}[keyof TTarget]
	: never

/**
 * The controls {@link Folder.addMany|`addMany`} and {@link Folder.bindMany|`bindMany`} read from
 * the same options bag as the per-key input options.
 */
type ManyControls<TTarget> = {
	/**
	 * An array of keys to exclude from a target object when generating inputs.
	 */
	exclude?: InferTargetKeys<TTarget>[]
	/**
	 * An array of keys to include in a target object when generating inputs.
	 */
	include?: InferTargetKeys<TTarget>[]
	/**
	 * Maximum total number of properties to process across all depths (prevents browser crashes from large objects).
	 * @default 50
	 */
	maxSize?: number
}

/**
 * The options bag for {@link Folder.addMany|`addMany`} and {@link Folder.bindMany|`bindMany`}:
 * per-key input options plus the {@link ManyControls}.  A target with a string index signature
 * gives its per-key options an index signature too, which every control would have to satisfy —
 * so there the index signature widens to admit the control values.
 */
type ManyOptions<TTarget, TOptions> = ManyControls<TTarget> &
	(string extends keyof TTarget
		? {
				[K in keyof TOptions]:
					| TOptions[K]
					| ManyControls<TTarget>[keyof ManyControls<TTarget>]
			}
		: TOptions)

/**
 * Resolves a target object to a type that represents the same structure, but with all values
 * replaced with the corresponding input type that would be generated by
 * {@link Folder.addMany|`addMany`} or {@link Folder.bindMany|`bindMany`}.
 * @template TTarget - The target object being used to generate inputs.
 */
export type InferInputs<TTarget> =
	TTarget extends Record<string, any>
		? { -readonly [K in keyof TTarget]: FieldInput<TTarget, K> }
		: never

/**
 * The input {@link InferInputs} gives a target's field.  A `null` or `undefined` in the field's
 * type says nothing about its input: its `value` option builds it (both verbs refuse it without),
 * typed by {@link InferTargetOptions} as the rest of the field's type, so a `number | null` field
 * gets an {@link InputNumber}.  A field typed only `null` or `undefined` could be any input.
 */
type FieldInput<TTarget, K extends keyof TTarget> = [NonNullable<TTarget[K]>] extends [never]
	? ValidInput
	: NonNullable<TTarget[K]> extends number
		? InputNumber
		: NonNullable<TTarget[K]> extends boolean
			? InputSwitch
			: NonNullable<TTarget[K]> extends ColorString | Color
				? InputColor
				: NonNullable<TTarget[K]> extends string
					? InferStringInput<NonNullable<TTarget[K]>>
					: IsLabeledOptions<NonNullable<TTarget[K]>> extends true
						? NonNullable<TTarget[K]> extends readonly LabeledOption<infer U>[]
							? InputSelect<ItemValue<NonNullable<TTarget[K]>, U>>
							: never
						: NonNullable<TTarget[K]> extends {
									value: infer V
									options: infer O extends readonly unknown[]
							  }
							? InputSelect<SelectValue<V, O>>
							: NonNullable<TTarget[K]> extends readonly (infer U)[]
								? InputArray<ItemValue<NonNullable<TTarget[K]>, U>>
								: NonNullable<TTarget[K]> extends () => void
									? InputButton
									: NonNullable<TTarget[K]> extends object
										? InferInputs<NonNullable<TTarget[K]>>
										: never

/**
 * Whether `_walk` reads an array as a select's options: its items are labeled options with no
 * other key, as `isLabeledOption` checks.  An array of `{ label, value, ...more }` is data, an
 * {@link InputArray}, and so is an empty one or an `any[]`, whose items nothing is known about.
 */
type IsLabeledOptions<A> = A extends readonly (infer U)[]
	? 0 extends 1 & U
		? false
		: [U] extends [LabeledOption<any>]
			? [Exclude<keyof U, 'label' | 'value'>] extends [never]
				? true
				: false
			: false
	: false

/**
 * The keys of a target whose values {@link Folder.addMany|`addMany`} and
 * {@link Folder.bindMany|`bindMany`} turn into folders: the nested objects that aren't a
 * {@link Color}, an array, or an inline `{ value, options }` select.  A plain `{ r, g, b }` is a
 * folder: `_walk` builds a color from a `Color` instance only.
 */
export type FolderKeys<T> = {
	[K in keyof T]-?: T[K] extends
		| number
		| boolean
		| string
		| Color
		| readonly unknown[]
		| ((...args: any[]) => any)
		| { value: unknown; options: readonly unknown[] }
		? never
		: T[K] extends object
			? K
			: never
}[keyof T]

/**
 * Why {@link Folder.bindMany|`bindMany`} refuses a field: the type a bare labeled-options array is
 * checked against, so the error names it.
 */
type UnbindableLabeledOptions =
	'bindMany() has no field to write a pick to in a bare labeled-options array: bind { value, options } instead, or addMany() it'

/**
 * The runtime twin of {@link UnbindableLabeledOptions}, for a target cast past it.
 */
function unbindableLabeledOptions(key: string) {
	return new Error(
		`bindMany(): "${key}" is an array of labeled options, which has no field to write a pick to. Bind { value, options } instead, or addMany() it.`,
	)
}

/**
 * A {@link Folder.bindMany|`bindMany`} target, with each bare labeled-options array in it (nested
 * folders included) swapped for {@link UnbindableLabeledOptions}.  `addMany` builds a select from
 * one, but a bound select writes its pick to the field, and here the field is the options.
 */
export type BindableTarget<T, TSkipped extends PropertyKey = never> = {
	[K in keyof T]: K extends TSkipped
		? T[K]
		: IsLabeledOptions<T[K]> extends true
			? UnbindableLabeledOptions
			: K extends FolderKeys<T>
				? BindableTarget<T[K]>
				: T[K]
}

/**
 * The keys at the top of a {@link Folder.bindMany|`bindMany`} target that `_walk` never reaches:
 * those its `exclude` names, and those an `include` leaves out.  An index signature's keys can't be
 * listed, so an `include` lifts nothing there.
 */
type SkippedKeys<T, TExclude, TInclude> =
	| TExclude
	| ([TInclude] extends [never]
			? never
			: string extends keyof T
				? never
				: Exclude<keyof T, TInclude>)

/**
 * The folders {@link Folder.addMany|`addMany`} and {@link Folder.bindMany|`bindMany`} build, keyed
 * like the target: each nested object's `folder`, and the folders nested in it under `subFolders`,
 * so a folder or input named `folder` can't collide with it.
 * @example
 * ```ts
 * const { folders } = gooey.addMany({ a: { b: { n: 1 } } })
 * folders.a.subFolders.b.folder // -> Folder
 * ```
 */
export type InferFolders<T> = {
	-readonly [K in FolderKeys<T>]: { folder: Folder; subFolders: InferFolders<T[K]> }
}

export interface FolderOptions {
	__type?: 'FolderOptions'

	/**
	 * The element to append the folder to (usually
	 * the parent folder's content element).
	 */
	container: HTMLElement

	/**
	 * The title of the folder.
	 * @default ''
	 */
	title?: string

	/**
	 * A preset namespace to use for saving/loading.  By default, the {@link title|`title`}
	 * is used, in combiniation with the parent folder's title (and so on up the hierarchy).
	 * Therefore, if you want to use presets, you will only need to set this if you:
	 * - Use the same title for multiple inputs _in the same {@link Folder}_, or
	 * - Leave all titles empty
	 * Otherwise, this can be left as the default and presets will work as expected.
	 * @default The provided `title`.
	 */
	presetId?: string

	/**
	 * The child folders of this folder.
	 */
	children?: Folder[]

	/**
	 * Whether the folder should be collapsed by default.
	 * @default false
	 */
	closed?: boolean

	/**
	 * Whether the folder should be hidden by default.  If a function is
	 * provided, it will be called to determine the hidden state.  Use
	 * {@link Folder.refresh} to update the hidden state.
	 * @default false
	 */
	hidden?: boolean | (() => boolean)

	/**
	 * Any controls this folder should contain.
	 */
	controls?: Map<string, ValidInput>

	/**
	 * Whether this Folder should be saved as a {@link FolderPreset} when saving the
	 * {@link GooeyPreset} for the {@link Gooey} this Folder belongs to.  If `false`, this Input will
	 * be skipped.
	 * @default true
	 */
	saveable?: boolean

	/**
	 * When `false`, inputs in this folder and its descendants never commit to the undo manager.
	 * @default true
	 */
	undoable?: boolean

	/**
	 * The order in which this input should appear in its folder relative to the other inputs.
	 * - To force an input to be first *(at the top of its folder)*, set `order` to `0` or below.
	 * - To force an input to be last *(at the bottom of its folder)*, set `order` to any number
	 * greater than number of inputs + 1.
	 * @default folder.inputs.size + folder.children.size + 1
	 */
	order?: number

	/**
	 * When `true`, a search input will be added to the folder's toolbar, allowing users to search
	 * for inputs within the folder by title.  By default, only the root folder is searchable.
	 * @default false
	 */
	searchable?: boolean

	/**
	 * Disables all user interactions and dims the folder brightness.  If a function is provided,
	 * it will be called to update the disabled state each time the {@link refresh} method runs.
	 * @default false
	 */
	disabled?: boolean | (() => boolean)
}

/**
 * @internal
 */
export interface InternalFolderOptions {
	__type?: 'InternalFolderOptions'

	/**
	 * The parent folder of this folder (or a circular reference if this is the root folder).
	 */
	parentFolder?: Folder

	/**
	 * The GUI instance this folder belongs to.
	 */
	gooey?: Gooey

	/**
	 * Whether this folder is the root folder.  Always true when
	 * creating a `new Folder()`. Always false inside of the
	 * `gooey.addFolder` and `folder.addFolder` methods.
	 * Be wary of infinite loops when setting manually.
	 * @default true
	 * @internal
	 */
	isRoot: boolean

	/**
	 * Temporarily bypasses the folder open/close animations upon creation.
	 * @internal
	 */
	_skipAnimations: boolean

	/**
	 * Hides the folder header.
	 * @default false
	 * @internal
	 */
	_headerless: boolean
}

/**
 * A folder preset stores the state of a folder and all of its inputs, as well as the state of all
 * child folders and their inputs.
 */
export interface FolderPreset {
	__type: 'FolderPreset'
	id: string
	title: string
	hidden: boolean
	children: FolderPreset[]
	inputs: InputPreset<any>[]
	/** The folder's {@link FolderMacro}, when it has one; its mapping is empty until both looks are captured. */
	macro?: MacroState
}

export interface FolderElements {
	header: HTMLElement
	title: HTMLElement
	contentWrapper: HTMLElement
	content: HTMLElement
	toolbar: {
		container: HTMLElement
		settingsButton?: HTMLButtonElement & { tooltip?: Tooltip }
		closeButton?: HTMLButtonElement & { tooltip?: Tooltip }
	}
}

export interface FolderEvents {
	/**
	 * When any input in the folder changes, this event emits the input that changed.
	 */
	change: ValidInput

	/**
	 * When the folder is opened or closed, this event emits the new
	 * {@link Folder.closed | `closed`} state.
	 */
	toggle: Folder['closed']['value']

	/**
	 * Fires when {@link Folder.refresh} is called.
	 */
	refresh: void

	/**
	 * Fired after the folder and all of it's children/graphics have been mounted.
	 */
	mount: void

	/**
	 * Fires when the folder is opened.
	 */
	open: void

	/**
	 * Fires when the folder is closed.
	 */
	close: void
}
//#endregion Types

//#region Constants ··············································································¬

const FOLDER_DEFAULTS = Object.freeze({
	presetId: '',
	title: '',
	children: [],
	closed: false,
	hidden: false,
	controls: new Map(),
	saveable: true,
	undoable: true,
	disabled: false,
}) satisfies Omit<FolderOptions, 'container'>

/**
 * Internal folder creation api defaults.
 */
const INTERNAL_FOLDER_DEFAULTS = {
	__type: 'InternalFolderOptions',
	parentFolder: undefined,
	isRoot: true,
	_skipAnimations: true,
	gooey: undefined,
	_headerless: false,
} as const satisfies InternalFolderOptions

//#endregion

/**
 * Folder is a container for organizing and grouping {@link Input|Inputs} and child Folders.
 *
 * This class should not be instantiated directly.  Instead, use the {@link Gooey.addFolder} and
 * {@link Folder.addFolder} methods.
 *
 * @example
 * ```typescript
 * const gooey = new Gooey()
 * const folder = gooey.addFolder({ title: 'My Folder' })
 * folder.addNumber({ title: 'foo', value: 5 })
 * ```
 */
export class Folder {
	//#region Props ··············································································¬
	__type = 'Folder' as const
	isRoot = true
	id = nanoid()
	gooey?: Gooey

	/**
	 * A preset namespace to use for saving/loading.  By default, the {@link title|`title`}
	 * is used, in combiniation with the parent folder's title (and so on up the hierarchy).
	 * Therefore, if you want to use presets, you will only need to set this if you:
	 * - Use the same title for multiple inputs _in the same {@link Folder}_, or
	 * - Leave all titles empty
	 * Otherwise, this can be left as the default and presets will work as expected.
	 * @default The provided `title`.
	 */
	presetId: string

	/**
	 * Whether this Folder should be saved as a {@link FolderPreset} when saving the
	 * {@link GooeyPreset} for the {@link Gooey} this Folder belongs to.  If `false`, this Input will
	 * be skipped.
	 * @default true
	 */
	saveable: boolean

	/**
	 * When `false`, inputs in this folder and its descendants never commit to the undo manager.
	 * @default true
	 */
	undoable: boolean

	/**
	 * Whether a change in this folder records an undo step: `false` when it or any folder above
	 * it is `undoable: false`.
	 */
	get isUndoable(): boolean {
		let folder: Folder = this
		for (;;) {
			if (folder.undoable === false) return false
			if (folder.isRoot) return true
			folder = folder.parentFolder
		}
	}

	/**
	 * The child folders of this folder.
	 */
	children = [] as Folder[]

	/**
	 * All inputs added to this folder.
	 */
	inputs = new Map<string, ValidInput>()

	/**
	 * The folder's macro slider, if {@link addMacro} gave it one.
	 */
	macro?: FolderMacro

	/**
	 * The root folder.  All folders share a reference to the same root folder.
	 */
	root: Folder

	/**
	 * The parent folder of this folder (or a circular reference if this is the root folder).
	 */
	parentFolder: Folder

	/**
	 * The folder containing Gooey instance settings, like the `ui` and `presets` sections.
	 */
	settingsFolder!: Folder

	/**
	 * An observable responsible for the folder's open/closed state.  Setting this value will
	 * open/close the folder, and subscribing to this value will allow you to listen for
	 * open/close events.
	 */
	closed: State<boolean>

	/**
	 * The folder's root container element, containing all other related folder {@link elements}.
	 */
	element: HTMLDivElement

	/**
	 * All HTMLElements that make up the folder's UI.
	 */
	elements = {} as {
		header: HTMLElement
		title: HTMLElement
		contentWrapper: HTMLElement
		content: HTMLElement
		toolbar: {
			container: HTMLElement
			settingsButton?: HTMLButtonElement & { tooltip?: Tooltip }
			closeButton?: HTMLButtonElement & { tooltip?: Tooltip }
		}
	}

	/**
	 * The animated svg graphics belonging to the folder.
	 */
	graphics?: {
		icon: HTMLDivElement
		connector?: {
			container: HTMLDivElement
			svg: SVGElement
			path: SVGPathElement
			update: () => void
		}
	}

	/**
	 * The event manager for the folder.  This should rarely need to be accessed directly, since
	 * subscribing to events can be done with a Folder's {@link on} method.
	 * @internal
	 */
	evm = new EventManager<FolderEvents>(['change', 'refresh', 'toggle', 'open', 'close', 'mount'])

	/**
	 * Equivalent to `addEventListener`.
	 */
	on = this.evm.on.bind(this.evm)

	/**
	 * The pixel height of the folder header element.
	 * @internal
	 */
	private initialHeaderHeight = 0

	private _title: string
	private _hidden: boolean | (() => boolean) = false
	private _disabled = () => false
	private _log: Logger
	/**
	 * Used to disable clicking the header to open/close the folder.
	 */
	private _disabledTimer?: ReturnType<typeof setTimeout>
	/**
	 * The time in ms to wait after mousedown before disabling toggle for a potential drag.
	 */
	private _clickTime = 200
	/**
	 * Whether clicking the header to open/close the folder is disabled.
	 */
	private _clicksDisabled = false
	private _depth = -1
	/**
	 * Maps preset ids to their inputs.
	 */
	private static _presetIdMap = new Map<string, string>()
	/**
	 * Default maximum number of properties to process in addMany/bindMany.
	 */
	private static _DEFAULT_MAX_SIZE = 50
	/**
	 * The duration of the open/close and hide/show animations in ms.
	 * @default 350
	 *
	 * @todo This needs to sync with the animation duration in the css.
	 */
	private _animDuration = 350
	//#endregion
	constructor(options: FolderOptions) {
		if (!('container' in options)) {
			throw new Error('Folder must have a container.')
		}

		const opts = Object.assign(
			{},
			FOLDER_DEFAULTS,
			INTERNAL_FOLDER_DEFAULTS,
			{
				gooey: this.gooey,
				isRoot: true,
			} as const,
			options,
		) as FolderOptions & InternalFolderOptions

		this._log = new Logger(`Folder ${opts.title}`, {
			fg: 'DarkSalmon',
			// TODO REMOVE THIS AFTER TESTING `svelte-starter`
			logLevel: BROWSER ? 'error' : 'debug',
		})
		this._log.fn('constructor').debug({ opts, this: this })

		this.isRoot = opts.isRoot

		if (this.isRoot) {
			this._depth = 0
			this.parentFolder = this
			this.root = this
		} else {
			if (!opts.parentFolder) {
				throw new Error('Non-root folders must have a parent folder.')
			}
			this.parentFolder = opts.parentFolder
			this._depth = this.parentFolder._depth + 1
			this.root = this.parentFolder.root
		}

		this.gooey = opts.gooey
		this._title = opts.title ?? ''

		// const createStyleMutationTracker = (element: HTMLElement) => {
		// 	const originalStyle = element.style

		// 	const handler: ProxyHandler<CSSStyleDeclaration> = {
		// 		set(target, property, value) {
		// 			console.log(`Style property "${String(property)}" is being set to "${value}"`)
		// 			if (property === 'height') {
		// 				console.trace()
		// 			}
		// 			return Reflect.set(target, property, value)
		// 		},
		// 		get(target, property) {
		// 			const value = Reflect.get(target, property)
		// 			if (typeof value === 'function') {
		// 				return function (...args: any[]) {
		// 					console.log(
		// 						`Style method "${String(property)}" called with arguments:`,
		// 						args,
		// 					)
		// 					// console.trace()
		// 					return value.apply(target, args)
		// 				}
		// 			}
		// 			return value
		// 		},
		// 	}

		// 	const proxyStyle = new Proxy(originalStyle, handler)

		// 	Object.defineProperty(element, 'style', {
		// 		get() {
		// 			return proxyStyle
		// 		},
		// 		set(value) {
		// 			// console.trace()
		// 			console.log('Attempting to overwrite entire style object', originalStyle, value)
		// 			Object.assign(originalStyle, value)
		// 		},
		// 	})

		// 	return element
		// }
		// todo - there is a bug if `size.height` is found for the associated localstorage key -- setting a strict folder height breaks everything (vertical layout) -- we need a more difinitive way to disable height changes in `Resizable` other than the existence of the option or localstorage value
		// this.element = createStyleMutationTracker(this._createElement(opts))
		this.element = this._createElement(opts)

		this.element.style.setProperty(
			'order',
			opts.order?.toString() ??
				`${this.parentFolder.children.length + this.parentFolder.inputs.size + 1}`,
		)
		this.elements = this._createElements(this.element)

		this.presetId = opts.presetId || this._resolvePresetId()

		opts.closed ??= false
		if (
			typeof this.gooey!.opts.storage === 'object' &&
			typeof this.gooey!.opts.storage.closed === 'boolean'
		) {
			// @ts-expect-error @internal
			let closedStorage = this.gooey!._closedMap.get()[this.presetId]
			if (typeof closedStorage !== 'undefined') opts.closed = closedStorage
		}
		this.closed = state(opts.closed)

		this.saveable = !!opts.saveable
		this.undoable = opts.undoable !== false

		if (this.isRoot || opts.searchable) {
			new Search(this)
		}

		this.element.classList.add('instant')
		this.initialHeaderHeight = this.elements.header.scrollHeight

		if (typeof opts.hidden === 'function') {
			this._hidden = opts.hidden
		} else {
			this._hidden = !!opts.hidden
		}

		this._disabled = toFn(opts.disabled ?? false)

		this._createGraphics(opts._headerless).then(() => {
			if (opts.closed) {
				this.close({ updateState: true, instant: true })
			}

			this.evm.emit('mount')

			// Open/close the folder when the closed state changes.
			this.evm.add(
				this.closed.subscribe(v => {
					v ? this.close() : this.open()
					// @ts-expect-error @internal
					this.gooey._closedMap.update(m => {
						m[this.presetId] = v
						return m
					})
				}),
			)

			if (this._hidden) this.hide(true)
		})

		setTimeout(() => {
			this.element.classList.toggle('disabled', this._disabled())
		}, 100)
	}

	//#region Getters/Setters ····································································¬

	/**
	 * The folder's title.  Changing this will update the UI.
	 */
	get title(): string {
		return this._title
	}
	set title(v: string) {
		if (v === this._title) return
		this._title = v
		const title = this.elements.title
		// The text lands now.  Written only at the end of an animation, it never landed on a hidden
		// window or a background tab, where the animation doesn't run to its end.
		title.textContent = titleText(v)
		// Only where it can be seen, and with no `fill`, so the title's own styles hold once it ends.
		if (title.isConnected && !this.hidden && title.checkVisibility?.() !== false) {
			title.animate([{ opacity: 0, transform: 'translateY(.33rem)' }, {}], {
				duration: 75,
				easing: 'ease-in',
			})
		}
	}

	/**
	 * Whether the folder is visible.
	 */
	get hidden(): boolean {
		return typeof this._hidden === 'function' ? this._hidden() : this._hidden
	}
	set hidden(v: boolean | (() => boolean)) {
		this._hidden = v
		this._updateHiddenState()
	}

	/**
	 * Whether the input is disabled.  Modifying this value will update the UI.
	 */
	get disabled(): boolean {
		return this.element.classList.contains('disabled')
	}
	set disabled(v: boolean | (() => boolean)) {
		this.element.classList.toggle('disabled', toFn(v)())
	}

	/**
	 * A flat array of all child folders of this folder (and their children, etc).
	 */
	get allChildren(): Folder[] {
		return this.children.flatMap<Folder>(child => [child, ...child.allChildren])
	}

	/**
	 * A flat array of all inputs in all child folders of this folder (and their children, etc).
	 * See Input Generators region.
	 */
	get allInputs(): Map<string, ValidInput> {
		const allControls = new Map<string, ValidInput>()
		for (const child of [this, ...this.allChildren]) {
			for (const [key, value] of child.inputs.entries()) {
				allControls.set(key, value)
			}
		}
		return allControls
	}

	isRootFolder(): this is Folder & { isRoot: true } {
		return this.isRoot
	}
	//#endregion Getters/Setters

	//#region Folders ············································································¬

	addFolder(title?: string, options?: Partial<FolderOptions>): Folder {
		options ??= {}
		options.title ??= title
		this._log.fn('addFolder').debug({ options, this: this })

		const defaults = Object.assign({}, INTERNAL_FOLDER_DEFAULTS, {
			parentFolder: this,
			depth: this._depth + 1,
			gooey: this.gooey,
		})

		const overrides = {
			__type: 'InternalFolderOptions',
			container: this.elements.content,
			gooey: this.gooey,
			isRoot: false,
		}

		const opts = Object.assign({}, defaults, options, overrides) as FolderOptions &
			InternalFolderOptions

		const folder = new Folder(opts)
		folder.on('change', v => this.evm.emit('change', v))

		this.children.push(folder)

		if (opts._headerless) {
			folder.initialHeaderHeight ??= folder.elements.header.scrollHeight
			folder.elements.header.style.display = 'none'
		}

		this.gooey?.refreshPosition()

		return folder
	}

	/** {@link _handleClick} bound once, so dispose removes the same function the header got. */
	private _onHeaderPointerdown = (event: PointerEvent): void => this._handleClick(event)

	private _handleClick(event: PointerEvent): void {
		if (event.button !== 0) return

		this._log.fn('#handleClick').debug({ event, this: this })

		this.element.removeEventListener('pointerup', this.toggle)

		// A press on a toolbar control is never a toggle, so nothing is armed for its release.  The
		// release can land outside this folder (a drag down a column of toolbar buttons), and a
		// toggle left armed and disabled would then swallow the header's next real click.
		if (composedPathContains(event, 'gooey-cancel')) {
			clearTimeout(this._disabledTimer)
			this._clicksDisabled = false
			return
		}

		this.element.addEventListener('pointerup', this.toggle, { once: true })

		// We need to watch for the mouseup event within a certain timeframe
		// to make sure we don't accidentally trigger a click after dragging.
		clearTimeout(this._disabledTimer)
		// First we delay the drag check to allow for messy clicks.
		this._disabledTimer = setTimeout(() => {
			this.elements.header.removeEventListener('pointermove', this._disableClicks)
			this.elements.header.addEventListener('pointermove', this._disableClicks, {
				once: true,
			})

			// Then we set a timer to disable the drag check.
			this._disabledTimer = setTimeout(() => {
				this.elements.header.removeEventListener('pointermove', this._disableClicks)
				this.element.removeEventListener('pointerup', this.toggle)
				this._clicksDisabled = false
			}, this._clickTime)
		}, 150)

		if (this._clicksDisabled) return
	}
	private _disableClicks = (): void => {
		if (!this._clicksDisabled) {
			this._clicksDisabled = true
			this._log.fn('disable').debug('Clicks DISABLED')
		}
		this._clicksDisabled = true
		clearTimeout(this._disabledTimer)
	}
	private _resetClicks(): void {
		this._log.fn('cancel').debug('Clicks ENABLED')
		removeEventListener('pointerup', this.toggle)
		this._clicksDisabled = false
	}

	//#region Open/Close ······················································¬

	toggle = (): this => {
		this._log.fn('toggle').debug()
		clearTimeout(this._disabledTimer)
		if (this._clicksDisabled) {
			this._resetClicks()
			return this
		}

		// If the folder is being dragged, don't toggle.
		if (this.element.classList.contains('gooey-dragged')) {
			this.element.classList.remove('gooey-dragged')
			return this
		}

		const state = !this.closed.value

		this.closed.set(state)

		this.evm.emit('toggle', state)

		return this
	}

	open(options?: {
		/**
		 * Whether to update the folder's {@link closed} state.  Used internally to avoid loops.
		 * @default true
		 */
		updateState?: boolean
		/**
		 * Whether to open the folder instantly, bypassing the animation.
		 * @default false
		 */
		instant?: boolean
	}): this {
		const { updateState = true, instant = false } = options ?? {}
		this._log.fn('open').debug(updateState || instant ? { updateState, instant } : '')

		this.element.classList.remove('closed')
		this.evm.emit('open')
		if (updateState) this.closed.set(false)

		this._clicksDisabled = false

		this._toggleClass()
		animateConnector(this, 'open', { instant })
		return this
	}

	close(options?: {
		/**
		 * Whether to update the folder's {@link closed} state.  Defaults to `false` to avoid
		 * getting caught in a feedback loop.
		 * @default true
		 */
		updateState?: boolean
		/**
		 * Whether to open the folder instantly, bypassing the animation.
		 * @default false
		 */
		instant?: boolean
	}): this {
		const { updateState = true, instant = false } = options ?? {}
		this._log.fn('close').debug(updateState || instant ? { updateState, instant } : '')

		this.element.classList.add('closed')
		if (updateState) this.closed.set(true)
		this.evm.emit('close')
		this._clicksDisabled = false

		this._toggleClass()
		animateConnector(this, 'close', { instant })
		return this
	}

	private static _EASE = {
		show: 'cubic-bezier(.05,1,.56,.91)',
		hide: 'cubic-bezier(0.9, 0, 0.9, 0)',
		slow: 'cubic-bezier(.41,.77,.36,.96)',
	}

	private static _SHOW_ANIM = [
		{
			offset: 0,
			gridTemplateRows: '0fr',
			clipPath: 'inset(50%)',
			webkitClipPath: 'inset(50%)',
			easing: Folder._EASE.show,
		},
		{
			offset: 0.1,
			clipPath: 'inset(49% 50%)',
			webkitClipPath: 'inset(49% 50%)',
			easing: Folder._EASE.show,
			filter: 'brightness(10)',
		},
		{
			offset: 0.35,
			clipPath: 'inset(49% 0%)',
			webkitClipPath: 'inset(49% 0%)',
			easing: 'linear',
			filter: 'brightness(1)',
		},
		{
			offset: 0.36,
			clipPath: 'inset(49% 0%)',
			webkitClipPath: 'inset(49% 0%)',
			easing: Folder._EASE.slow,
		},
		{
			offset: 1,
			gridTemplateRows: '1fr',
			clipPath: 'inset(0%)',
			webkitClipPath: 'inset(0%)',
		},
	]

	private static _HIDE_ANIM = [
		{
			offset: 0,
			gridTemplateRows: '0fr',
			clipPath: 'inset(50%)',
			webkitClipPath: 'inset(50%)',
			easing: Folder._EASE.hide,
		},
		{
			offset: 0.1,
			clipPath: 'inset(49% 50%)',
			webkitClipPath: 'inset(49% 50%)',
			filter: 'brightness(10)',
		},
		{
			offset: 0.42,
			clipPath: 'inset(49% 0%)',
			webkitClipPath: 'inset(49% 0%)',
			filter: 'brightness(1)',
		},
		{
			offset: 0.43,
			clipPath: 'inset(49% 0%)',
			webkitClipPath: 'inset(49% 0%)',
			easing: Folder._EASE.slow,
		},
		{
			offset: 1,
			gridTemplateRows: '1fr',
			clipPath: 'inset(0%)',
			webkitClipPath: 'inset(0%)',
		},
	]

	toggleHidden(
		/**
		 * Whether to show the folder instantly, bypassing the animation.
		 * @default false
		 */
		instant = false,
	): this {
		this._log.fn('toggleHidden').debug()
		this.hidden ? this.show(instant) : this.hide(instant)
		return this
	}

	async show(
		/**
		 * Whether to show the folder instantly, bypassing the animation.
		 * @default false
		 */
		instant = false,
	): Promise<this> {
		this._log.fn('show').debug({ instant })
		this._hidden = false
		this.element.classList.remove('hidden')

		const anim = await this.element.animate(Folder._SHOW_ANIM, {
			duration: instant ? 0 : this._animDuration,
			fill: 'forwards',
		}).finished

		if (!this._hidden && this.element) anim.commitStyles()

		return this
	}

	async hide(
		/**
		 * Whether to show the folder instantly, bypassing the animation.
		 * @default false
		 */
		instant = false,
	): Promise<this> {
		this._log.fn('hide').debug({ instant })
		this._hidden = true
		this.element.classList.add('hidden')

		const anim = await this.element.animate(Folder._HIDE_ANIM, {
			duration: instant ? 0 : this._animDuration,
			direction: 'reverse',
			fill: 'forwards',
		}).finished

		if (this._hidden && this.element) anim.commitStyles()

		return this
	}

	private _updateHiddenState() {
		const shouldHide = this.hidden
		if (shouldHide !== this.element.classList.contains('hidden')) {
			shouldHide ? this.hide(true) : this.show(true)
		}
	}

	private _toggleTimeout!: ReturnType<typeof setTimeout>
	private _toggleClass = (classname = 'animating' as string | string[]): void => {
		const classes = Array.isArray(classname) ? classname : [classname]
		this.element.classList.add(...classes)

		clearTimeout(this._toggleTimeout)
		this._toggleTimeout = setTimeout(() => {
			this.element.classList.remove(...classes)
		}, this._animDuration)
	}
	//#endregion Open/Close

	//#region Save/Load ·······················································¬

	private _resolvePresetId = (identifiers: string[] = [], opts?: InputOptions): string => {
		const parts = [] as string[]

		let id = opts?.presetId

		if (!id) {
			let folder: Folder = this
			while (!folder.isRoot) {
				parts.unshift(folder.title)
				folder = folder.parentFolder
			}

			// The root's id, fixed when it was built, not its title: a renamed root
			// (`gooey.title = …`) would otherwise move every id derived after the rename, and with
			// it each folder's stored `closed` state.  The two are the same until a rename.
			parts.unshift(this.root.presetId ?? this.root.title)
		}

		id ??= [...parts, ...identifiers].join('__')

		let i = 0
		while (this.inputs.has(id)) {
			i++
			id = i ? `${id}_${i}` : id
		}

		this._log.fn('resolvePresetId', this.title, ...identifiers).debug({ id, opts, this: this })
		return id
	}

	save(): FolderPreset {
		this._log.fn('save').debug({ this: this })

		if (this.saveable !== true) {
			throw new Error('Attempted to save unsaveable Folder: ' + this.title)
		}

		const preset: FolderPreset = {
			__type: 'FolderPreset',
			id: this.presetId,
			title: this.title,
			// closed: this.closed.value,
			hidden: toFn(this._hidden)(),
			children: this.children.filter(c => c.saveable).map(child => child.save()),
			inputs: Array.from(this.inputs.values())
				.filter(i => i.opts.saveable)
				.map(input => input.save()),
		}

		// Saved even when empty, so a missing field only ever means "saved before the macro existed".
		if (this.macro) preset.macro = this.macro.save()

		return preset
	}

	/**
	 * Updates all inputs with values from the {@link FolderPreset}.  If the preset has children,
	 * those presets will also be passed to the corresponding child folders'
	 * {@link Folder.load|`load`} method.
	 */
	load(preset: FolderPreset): this {
		this._log.fn('load').debug({ preset, this: this })

		// this.closed.set(preset.closed) // todo - global settings?

		if (preset.hidden !== this.hidden) {
			preset.hidden ? this.hide() : this.show(true)
		}

		const inputs = [...this.inputs.values()]
		for (let i = 0; i < this.inputs.size; i++) {
			const input = inputs[i]
			// Unsaveable inputs (i.e. `addElement` content) were never written to the preset.
			if (!input.opts.saveable) continue

			const inputPreset = preset.inputs.find(c => c.presetId === input.opts.presetId)
			if (!inputPreset) {
				if (i === this.inputs.size - 1) {
					console.warn(
						`Missing input for preset title "${preset.title}" with presetId "${input.opts.presetId}"`,
						{
							preset,
							input,
							inputs: this.inputs,
							input_presetIds: [...this.inputs.values()].map(i => i.opts.presetId),
							this: this,
						},
					)
				}
				continue
			}

			// TODO - Fix this properly!!  Casting as any for now.
			;(input as any).load(inputPreset)
		}

		for (let i = 0; i < this.children.length; i++) {
			const child = this.children[i]
			if (!child.saveable) continue

			const folderPreset = preset.children?.find(f => f.id === child.presetId)
			if (!folderPreset) {
				if (i === this.children.length - 1) {
					console.warn(`No folder found with presetId: ${preset.id}`, {
						child,
						preset,
						this: this,
					})
				}
				continue
			}

			child.load(folderPreset)
		}

		// Last, and it writes no input: the preset's own values stay what the inputs hold.  An empty
		// saved macro clears this one; a preset from before the macro existed leaves it alone.
		if (preset.macro && this.macro) this.macro.load(preset.macro)

		return this
	}

	//#endregion Save/Load
	//#endregion Folders

	//#region Input Generators ···································································¬

	/**
	 * Updates the ui for all inputs belonging to this folder to reflect their current values.
	 */
	refresh(): this {
		this._log.fn('refresh').debug(this)

		const disabledState = this._disabled()
		if (disabledState !== this.disabled) {
			this.disabled = disabledState
		}

		this._updateHiddenState()
		this._refreshIcon()

		this.refreshAll()

		return this
	}

	/**
	 * Updates the ui for all inputs in this folder and all child folders recursively.
	 */
	refreshAll(): this {
		for (const input of this.allInputs.values()) {
			input.refresh()
		}

		this.evm.emit('refresh')
		return this
	}

	/**
	 * Registers all new inputs by adding them to the {@link inputs|folder inputs} map, updating
	 * the internal preset-id map, and and refreshing the folder icon (debounced slightly).
	 */
	private _registerInput<T extends ValidInput>(input: T, presetId: string): T {
		let i = 0
		let titleId = input.title || input.id
		while (this.inputs.has(titleId)) {
			titleId = `${input.title}_${i}`
			i++
		}
		this.inputs.set(titleId, input)
		Folder._presetIdMap.set(input.id, presetId)
		this._refreshIcon()
		this.gooey?.refreshPosition()
		return input
	}

	/**
	 * Takes in a title, value, and options, and return an updated options object.
	 *
	 * Updates:
	 * - {@link InputOptions.title|`title`}
	 * - {@link InputOptions.value|`value`}
	 * - {@link InputOptions.presetId|`presetId`}
	 */
	private _resolveOpts<TValue extends ValidInputValue, TOptions extends InputOptions>(
		t: string,
		v?: TValue,
		o?: TOptions,
	): TOptions & { title: string; value: TValue; presetId: string } {
		o ??= {} as TOptions
		o.title ??= t
		if (typeof v !== 'undefined') o.value ??= v
		o.presetId ??= this._resolvePresetId([t])
		return o as TOptions & { title: string; value: TValue; presetId: string }
	}

	//#region Add ····························································¬

	// prettier-ignore
	// Select overloads must come first so they take precedence when `options` is provided
	add<T>(title: string, initialValue: { value: T; options: Array<Option<T>> }): InputSelect<T>
	// prettier-ignore
	add<T, O extends { options: Array<any> }>(title: string, initialValue: T, options: O): InputSelect<T>
	// prettier-ignore
	add<T extends boolean>(title: string, initialValue: T, options?: SwitchInputOptions): InputSwitch
	// prettier-ignore
	add<T extends number>(title: string, initialValue: T, options?: NumberInputOptions): InputNumber
	// prettier-ignore
	add<T extends ColorFormat>(title: string, initialValue: T, options?: ColorInputOptions): InputColor
	// prettier-ignore
	add<T extends string>(title: string, initialValue: T, options?: TextInputOptions): InferStringInput<T>
	// prettier-ignore
	add<T extends (() => void)>(title: string, initialValue: T, options?: ButtonInputOptions): InputButton
	// prettier-ignore
	add<T>(title: string, initialValue: T[], options?: ArrayInputOptions<T>): InputArray<T>
	/**
	 * Adds an input to the folder based on the type of the `initialValue` parameter.
	 * @param title - The title of the input to display in the label area of the input's "row".
	 * @param initialValue - The initial value of the input.  The type of this value will determine
	 * the type of input created.
	 */
	add<const T extends ValidInputValue, const O extends InferOptions<T>>(
		title: string,
		initialValue: T | T[] | ValidInputValue[],
		options?: O,
	): InferInput<T> | InputArray<ValidInputValue> {
		const opts = this._resolveOpts(title, initialValue as any, options)
		const input = this._createInput(opts)
		this._registerInput(input, opts.presetId)
		this._log.fn('add').debug({ input, opts })
		return input as any
	}
	//#endregion Add

	// TODO delete this after the API design for `addSelect`, `add`, `addMany`, `bindSelect`, `bind`, and `bindMany` are finalized for `InputSelect`.
	// // note to llms: the characters "//=>"" tell the ide to render the type inline, and is only visible to the user.
	// _test() {
	// 	const arr = this.add('arr', ['a', 'b', 'c']) // const arr: InputArray<string>
	// 	arr //=>

	// 	const sel1 = this.addSelect('sel3', 'foo', { options: ['foo', 'bar', 'baz'] }) // I like this API because it communicates the importance of the input.value being the selected option's value.
	// 	sel1 //=>
	// 	//^ InputSelect<string> (asserted in InputSelect.test.ts)

	// 	const sel3 = this.addSelect('sel1', { value: 'a', options: ['a', 'b', 'c'] }) //  I like this API because it doesn't require additional options.options to be specified.
	// 	sel3 //=>
	// 	//^ InputSelect<string> (asserted in InputSelect.test.ts)

	// 	// This is a currently supported API, but it's no longer intuitive because `value` is no longer `LabeledOption<T>`, and is now just `T`, so it should probably be removed.
	// 	const sel2 = this.addSelect('sel2', [{ value: 'a', label: 'Option A' }], { initialValue: { value: 'a', label: 'Option A' } })
	// 	// I don't know why this works too and what the difference is -- that's confusing... but this likely also shares problems with the old API above.
	// 	const sel2 = this.addSelect('sel2', [{ value: 'a', label: 'Option A' }], { value: { value: 'a', label: 'Option A' } })
	// 	sel2 //=>
	// }

	//#region Bind ···························································¬

	/**
	 * Binds an input to a target object and key.  The input will automatically update the target
	 * object's key when the input value changes.
	 * @param target - The object to bind the input to.
	 * @param key - The key of the target object to bind the input to.
	 * @param options - The {@link InputOptions}, the type of which is inferred based on the type
	 * of the value at the {@link target} object's {@link key}.
	 * @example
	 * ```ts
	 * const gui = new Gooey()
	 *
	 * // Some state.
	 * const params = { foo: 5, bar: 'baz', qux: true }
	 *
	 * const numberInput = gui.bind(params, 'foo', { min: 0, max: 10, step: 1 })
	 * //    ^? InputNumber
	 *
	 * // By default, the `title` is inferred from the key.
	 * // To override it, use the `title` option:
	 * const switchInput = gui.bind(params, 'qux', { title: 'Kwucks' })
	 * ```
	 */
	bind<
		TTarget extends Record<string, any>,
		TKey extends keyof TTarget,
		const TValue extends TTarget[TKey],
		TOptions extends InferOptions<TValue>,
		TInput extends InferInput<TValue>,
	>(target: TTarget, key: TKey, options: Partial<TOptions> = {}): TInput {
		const title = options.title ?? (key as string)
		const value = target[key] as TValue

		// TODO -  Handle nested objects by creating folders and binding recursively.
		// // TODO - review this edit from Claude carefully:
		// // TODO - edit - yea it literally just crashes the consumer's browser tab with an infinite loop -_-
		// // if (
		// // 	typeof value === 'object' &&
		// // 	value !== null &&
		// // 	!Array.isArray(value) &&
		// // 	!isColor(value) &&
		// // 	!isLabeledOption(value)
		// // ) {
		// // 	const folderOptions = (options as any)?.folderOptions || {}
		// // 	const folder = this.addFolder(title, folderOptions)
		// // 	const result = folder.bindMany(value as any, options as any)
		// // 	return result as unknown as TInput
		// // }

		const opts = this._resolveOpts(title, value, options)

		opts.value ??= value
		opts.binding = { target, key, initial: opts.value }

		const input = this._createInput(opts)
		this._registerInput(input, opts.presetId)

		return input as unknown as TInput
	}

	/**
	 * Takes an object and generates a set of inputs based on the object's keys and values.  Any
	 * nested objects will result in child folders being created.  Options can be passed to
	 * customize the inputs generated, and to exclude/include specific keys.
	 *
	 * A `null` or `undefined` field says nothing about its input, so its `value` option builds it
	 * (`{ count: { value: 0 } }` for a `number | undefined` field).  A null or undefined field with
	 * no `value` option throws, before any input is built, as it does in
	 * {@link Folder.bindMany|`bindMany`}.
	 * @param target - The object to generate inputs from.
	 * @param options - Options to customize the inputs generated, as well as `include` and
	 * `exclude` arrays to omit certain keys.
	 * @example
	 * ```ts
	 * const gui = new Gooey()
	 *
	 * const params = {
	 *  myNumber: 5,
	 * 	myFolder: {
	 *    myOptions: 'foo',
	 * 	}
	 * }
	 *
	 * gui.addMany(params, {
	 *   myFolder: {
	 * folderOptions: title: 'My Folder' }}, // optional folder controls
	 * })
	 */
	addMany<
		const T extends object,
		const TOptions extends InferTargetOptions<T> = InferTargetOptions<T>,
		const TInputs extends InferInputs<T> = InferInputs<T>,
	>(
		target: T,
		options?: ManyOptions<T, TOptions>,
	): { folders: InferFolders<T>; inputs: TInputs } {
		this._log.fn('addMany').debug({ target, options }, this)

		const maxSize = options?.maxSize ?? Folder._DEFAULT_MAX_SIZE
		const opts = { ...(((options as any) || undefined) ?? {}), maxSize }
		this._walk(target, opts, this, new Set(), 'add', true)
		return this._walk(target, opts, this, new Set(), 'add')
	}

	/**
	 * Binds an input to each of a target object's keys, the way {@link Folder.addMany|`addMany`}
	 * adds them, so a change writes back to the target.  Nested objects become child folders.
	 *
	 * A bare array of labeled options (`[{ label, value }, …]`) is refused, by type and at runtime:
	 * a bound select writes its pick to the field, and that field holds the options.  Bind an inline
	 * `{ value, options }` instead, or {@link Folder.addMany|`addMany`} it.  A `null` or `undefined`
	 * field with no `value` option is refused too, at runtime only, since its type can't say what it
	 * holds; with one, the option is written to the field and builds its input.  A key that
	 * `exclude` names, or that an `include` leaves out, is never walked, so it isn't refused.  A
	 * refused target throws before any input is built.
	 *
	 * Inside a generic function the target's type is still open, so the refusal can't be checked
	 * and the call doesn't compile.  Pass the type and cast the target to get past it:
	 * ```ts
	 * function bindAll<V extends { n: number }>(v: { x: V; list: V[] }) {
	 * 	return gui.bindMany<typeof v>(v as any)
	 * }
	 * ```
	 * @param target - The object to bind inputs to.
	 * @param options - Options for the inputs, keyed like the target, plus `include`, `exclude`
	 * and `maxSize`.
	 * @example
	 * ```ts
	 * const params = { speed: 1, color: '#ff0000', shape: { sides: 3 } }
	 * const { inputs, folders } = gui.bindMany(params, { speed: { min: 0, max: 10 } })
	 * ```
	 */
	bindMany<
		const T extends object,
		const TOptions extends InferTargetOptions<T> = InferTargetOptions<T>,
		const TInputs extends InferInputs<T> = InferInputs<T>,
		const TExclude extends InferTargetKeys<T> = never,
		const TInclude extends InferTargetKeys<T> = never,
	>(
		target: T & BindableTarget<T, SkippedKeys<T, TExclude, TInclude>>,
		options?: ManyOptions<T, TOptions> & {
			exclude?: [TExclude] extends [never] ? InferTargetKeys<T>[] : readonly TExclude[]
			include?: [TInclude] extends [never] ? InferTargetKeys<T>[] : readonly TInclude[]
		},
	): { inputs: TInputs; folders: InferFolders<T> } {
		this._log.fn('bindMany').debug({ target, options }, this)

		const maxSize = options?.maxSize ?? Folder._DEFAULT_MAX_SIZE
		const opts = { ...(((options as any) || undefined) ?? {}), maxSize }
		this._walk(target as T, opts, this, new Set(), 'bind', true)
		return this._walk(target as T, opts, this, new Set(), 'bind')
	}
	//#endregion Bind

	private _walk<
		T extends Record<string, any>,
		TOptions extends InferTargetOptions<T> = InferTargetOptions<T>,
		TInputs extends InferInputs<T> = InferInputs<T>,
		TFolders extends InferFolders<T> = InferFolders<T>,
	>(
		target: T,
		options: TOptions & {
			exclude?: InferTargetKeys<T>[]
			include?: InferTargetKeys<T>[]
			maxSize?: number
		},
		folder: Folder,
		seen: Set<any>,
		/** The verb walking: `add` builds inputs, `bind` binds them to the target. */
		mode: 'bind' | 'add',
		/**
		 * A dry run builds nothing: the same keys, in the same order, to the same `maxSize`,
		 * throwing where the walk would, so a refused target throws before any of it is built.
		 */
		dry = false,
		/**
		 * Counts the total number of properties processed to prevent browser crashes from large objects with nested objects firing recursive calls to {@link bindMany}/{@link addMany}.
		 */
		_count = { value: 0 },
	): { inputs: TInputs; folders: TFolders } {
		const result = { inputs: {} as TInputs, folders: {} as NoInfer<TFolders> }
		const maxSize = options.maxSize ?? Folder._DEFAULT_MAX_SIZE

		if (seen.has(target)) return result
		seen.add(target)

		for (let [key, value] of Object.entries(target)) {
			if (_count.value >= maxSize) {
				if (!dry) {
					this._log
						.fn('_walk')
						.warn(
							`Reached maxSize limit (${maxSize}). Stopping processing.`,
							`Skipped properties: ${Object.keys(target).join(', ')}`,
						)
				}
				break
			}

			if (
				(Array.isArray(options['exclude']) && options['exclude'].includes(key as any)) ||
				(Array.isArray(options['include']) && !options['include'].includes(key as any))
			) {
				continue
			}

			let input: ValidInput | undefined = undefined

			// Per-key options share the bag with `exclude`, `include`, and `maxSize`, so a target key of
			// the same name finds a control value here — only an object is that key's options.
			const keyOptions = options[key as keyof T]
			const inputOptions = (
				isObject(keyOptions) && !Array.isArray(keyOptions) ? keyOptions : {}
			) as TOptions
			let folderOptions = {} as FolderOptions

			// A null or undefined field says nothing about its input, so it takes its type from a
			// `value` option, and is refused without one.  A bound field gets the option written to
			// it, because the bound input reads the field.
			if (value == null) {
				if (inputOptions['value'] == null) {
					throw new Error(
						`${mode}Many(): "${key}" is \`${value}\`, which says nothing about its input. Give it a "value" option.`,
						{ cause: { key, value, inputOptions } },
					)
				}

				value = inputOptions['value']
				if (mode === 'bind' && !dry) (target as Record<string, unknown>)[key] = value
			}

			if (dry) {
				// The branches below, for what can throw: a bound bare labeled-options array, and a folder.
				if (
					typeof value === 'object' &&
					value !== null &&
					!('value' in value && 'options' in value && Array.isArray(value.options)) &&
					!('options' in inputOptions) &&
					!isColor(value)
				) {
					if (!Array.isArray(value)) {
						this._walk(
							value,
							{ ...inputOptions, maxSize },
							folder,
							seen,
							mode,
							dry,
							_count,
						)
					} else if (mode === 'bind' && value.length > 0 && isLabeledOption(value[0])) {
						throw unbindableLabeledOptions(key)
					}
				}
				_count.value++
				continue
			}

			if (typeof value === 'object' && value !== null) {
				if ('value' in value && 'options' in value && Array.isArray(value.options)) {
					//? InputSelect ({ value: T, options: T[] } shape)
					// Bound to the config's own `value`, so a pick writes `target[key].value` and the
					// options stay on the target.
					input =
						mode === 'bind'
							? folder.bindSelect(value, 'value', {
									title: key,
									...inputOptions,
									options: value.options,
								} as any)
							: folder.addSelect(key, value as any)
				} else if ('options' in inputOptions) {
					//? InputSelect (options in inputOptions)
					input =
						mode === 'bind'
							? folder.bindSelect(target, key as keyof T, inputOptions as any)
							: folder.addSelect(key, target[key], inputOptions as any)
				} else if (isColor(value)) {
					//? InputColor
					input =
						mode === 'bind'
							? folder.bindColor(value, 'color', { title: key, ...inputOptions })
							: folder.addColor(key, value, inputOptions)
				} else if (Array.isArray(value)) {
					if (value.length > 0 && isLabeledOption(value[0])) {
						//? InputSelect (array of labeled options) - treat as { value, options } shape
						// A bound select writes its pick to the field, and this field is the options.
						if (mode === 'bind') throw unbindableLabeledOptions(key)
						input = folder.addSelect(key, {
							value: value[0].value,
							options: value,
						} as any)
					} else if ('options' in inputOptions) {
						//? InputSelect (explicit options provided)
						input =
							mode === 'bind'
								? folder.bindSelect(target, key as keyof T, inputOptions as any)
								: folder.addSelect(key, target[key], inputOptions as any)
					} else {
						//? InputArray (default for data arrays)
						input =
							mode === 'bind'
								? folder.bindArray(target, key as keyof T, inputOptions)
								: folder.addArray(key, value, inputOptions)
					}
				} else {
					//? Folder
					if ('folderOptions' in inputOptions) {
						folderOptions = inputOptions['folderOptions'] as FolderOptions
					} else if ('folderOptions' in value) {
						folderOptions = value.folderOptions
					}
					const newFolder = folder.addFolder(key, folderOptions)

					const res = this._walk(
						value,
						{ ...inputOptions, maxSize },
						newFolder,
						seen,
						mode,
						dry,
						_count,
					)

					// @ts-expect-error
					input = res.inputs

					// @ts-expect-error
					result.folders[key] = {
						folder: newFolder,
						subFolders: res.folders,
					}
				}
			} else {
				//? InputNumber | InputText | InputButton | InputColor
				input =
					mode === 'bind'
						? folder.bind(target, key as keyof T, inputOptions as any)
						: folder.add(key, value, inputOptions)
			}

			if (input) {
				// @ts-expect-error
				result.inputs[key] = input
				_count.value++
			}
		}

		return result
	}

	//#region Adders ·························································¬

	/**
	 * Adds a new {@link InputNumber} to the folder.
	 * @example
	 * ```ts
	 * const number = gui.addNumber('Foo', true)
	 * number.on('change', console.log)
	 * ```
	 */
	addNumber(
		title: string,
		value?: number,
		options = {} as Partial<NumberInputOptions>,
	): InputNumber {
		const opts = this._resolveOpts(title, value, options)
		const input = new InputNumber(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	bindNumber<K extends PropertyKey, T extends Record<K, number>>(
		target: T,
		key: K,
		options?: Partial<NumberInputOptions>,
	): InputNumber {
		const opts = this._resolveBinding(target, key, options)
		return this.addNumber(opts.title, opts.value, opts)
	}

	addText(title: string, value?: string, options?: TextInputOptions): InputText {
		const opts = this._resolveOpts(title, value, options)
		const input = new InputText(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	bindText<K extends PropertyKey, T extends Record<K, string>>(
		target: T,
		key: K,
		options?: Partial<TextInputOptions>,
	): InputText {
		const opts = this._resolveBinding(target, key, options)
		return this.addText(opts.title, opts.value, opts)
	}

	addColor(
		title: string,
		value?: ColorValue | (string & {}),
		options?: ColorInputOptions,
	): InputColor {
		const opts = this._resolveOpts(title, value, options)
		const input = new InputColor(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	/**
	 * Binds a color input to `target[key]`.  The field keeps the format it started in — a hex
	 * string stays that hex string, an `{ h, s, l }` object stays that object, a Color stays a Color.
	 */
	bindColor<K extends PropertyKey, T extends Record<K, ColorValue | (string & {})>>(
		target: T,
		key: K,
		options?: Partial<ColorInputOptions>,
	): InputColor {
		const opts = this._resolveBinding(target, key, options)
		return this.addColor(opts.title, opts.value, opts)
	}

	addButton(title: string, onclick: () => void, options?: ButtonInputOptions): InputButton {
		const opts = this._resolveOpts(title, onclick, options)
		opts.onClick = onclick || opts.value
		const input = new InputButton(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	/**
	 * Passes the function at `target[key]` to {@link addButton} as the `onclick` handler.
	 */
	bindButton<K extends PropertyKey, T extends Record<K, () => void>>(
		target: T,
		key: K,
		options?: Partial<ButtonInputOptions>,
	): InputButton {
		return this.addButton(String(key), target[key], options)
	}

	addButtonGrid(
		title: string,
		value: ButtonGridArrays,
		options?: Partial<ButtonGridInputOptions>,
	): InputButtonGrid {
		const opts = this._resolveOpts(title, value, options)
		const input = new InputButtonGrid(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	bindButtonGrid<K extends PropertyKey, T extends Record<K, ButtonGridArrays>>(
		target: T,
		key: K,
		options?: Partial<ButtonGridInputOptions>,
	): InputButtonGrid {
		return this.addButtonGrid(String(key), target[key], options)
	}

	/**
	 * Adds a new {@link InputSelect} to the folder.
	 * @example
	 * ```ts
	 * // Pattern 1: Value first, options in config (consistent with other inputs)
	 * gui.addSelect('theme', 'light', { options: ['light', 'dark'] })
	 *
	 * // Pattern 2: Inline value+options object (skip 3rd param, works great with addMany)
	 * gui.addSelect('theme', { value: 'light', options: ['light', 'dark'] })
	 *
	 * // Pattern 3: Labeled options (for non-primitives needing labels)
	 * gui.addSelect('item', { value: 1, options: [{ value: 1, label: 'One' }, { value: 2, label: 'Two' }] })
	 * ```
	 */
	addSelect<T>(
		title: string,
		valueOrConfig: T | { value: T; options: Array<Option<T>> },
		options?: SelectInputOptions<NoInfer<T>> & {
			value?: NoInfer<T>
			options?: Array<NoInfer<T>>
		},
	): InputSelect<T> {
		// Pattern 2: Inline { value, options } object
		// Pass it directly to _resolveOpts and let InputSelect constructor handle it.
		if (
			typeof valueOrConfig === 'object' &&
			valueOrConfig !== null &&
			'value' in valueOrConfig &&
			'options' in valueOrConfig
		) {
			const opts = this._resolveOpts(title, valueOrConfig as T, options)
			return this._registerInput(new InputSelect(opts, this), opts.presetId) as InputSelect<T>
		}

		// Pattern 1: Value first, options in config
		const opts = this._resolveOpts(title, valueOrConfig as T, options)
		if (!options?.options) {
			throw new Error(
				`addSelect: options array required. Use { options: [...] } in the third parameter.`,
			)
		}
		return this._registerInput(new InputSelect(opts, this), opts.presetId) as InputSelect<T>
	}
	/**
	 * Binds an {@link InputSelect} to a target object property.
	 * Requires `options` array to be provided in the options parameter.
	 * @example
	 * ```ts
	 * const params = { theme: 'light' }
	 * gui.bindSelect(params, 'theme', { options: ['light', 'dark'] })
	 * ```
	 */
	bindSelect<K extends PropertyKey, T extends Record<K, unknown>>(
		target: T,
		key: K,
		options: Partial<SelectInputOptions<T[K]>> & { options: Array<T[K]> },
	): InputSelect<T[K]> {
		const opts = this._resolveBinding(target, key, options)
		if (!options.options) {
			throw new Error(
				`bindSelect: options array required. Use { options: [...] } in the options parameter.`,
			)
		}
		opts.options = options.options
		opts.value = target[key]
		return this.addSelect(opts.title, opts.value, opts)
	}

	/**
	 * Adds a new {@link InputSwitch} to the folder.
	 * @example
	 * ```ts
	 * const switch = gui.addSwitch('Foo', true)
	 * switch.on('change', console.log)
	 * ```
	 */
	addSwitch(title: string, value: boolean, options?: SwitchInputOptions): InputSwitch {
		const opts = this._resolveOpts(title, value, options)
		const input = new InputSwitch(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	/**
	 * Binds an {@link InputSwitch} to the `boolean` at the target object's key.
	 * @example
	 * ```ts
	 * const params = { foo: true }
	 * const switch = gui.bindSwitch(params, 'foo')
	 * ```
	 */
	bindSwitch<K extends PropertyKey, T extends Record<K, boolean>>(
		target: T,
		key: K,
		options?: Partial<SwitchInputOptions>,
	): InputSwitch {
		const opts = this._resolveBinding(target, key, options)
		return this.addSwitch(opts.title, opts.value, opts)
	}

	/**
	 * Adds a new {@link InputArray} to the folder.
	 * @example
	 * ```ts
	 * const array = gui.addArray('Items', ['a', 'b', 'c'])
	 * array.on('change', console.log)
	 * ```
	 */
	addArray<T>(title: string, value: T[], options?: Partial<ArrayInputOptions<T>>): InputArray<T> {
		const opts = this._resolveOpts(title, value, options)
		const input = new InputArray(opts, this)
		return this._registerInput(input, opts.presetId)
	}

	/**
	 * Binds an {@link InputArray} to the array at the target object's key.
	 * @example
	 * ```ts
	 * const params = { items: ['a', 'b', 'c'] }
	 * const array = gui.bindArray(params, 'items')
	 * ```
	 */
	bindArray<K extends PropertyKey, T extends Record<K, unknown[]>>(
		target: T,
		key: K,
		options?: Partial<ArrayInputOptions<T[K][number]>>,
	): InputArray<T[K][number]> {
		const opts = this._resolveBinding(target, key, options)
		return this.addArray(opts.title, opts.value, opts)
	}

	/**
	 * Adds a new {@link InputElement} to the folder, mounting arbitrary content in place of a
	 * controller.  The content is either an existing element, or a mount function receiving the
	 * container (and optionally returning a cleanup function).  It has no value to serialize, so
	 * it's skipped when saving and loading presets.
	 * @example
	 * ```ts
	 * gui.addElement('Notes', container => {
	 * 	container.innerHTML = renderMarkdown(notes)
	 * 	return () => container.replaceChildren()
	 * })
	 * ```
	 */
	addElement(
		title: string,
		content: ElementContent,
		options?: Partial<ElementInputOptions>,
	): InputElement {
		const opts = this._resolveOpts(title, content, options)
		const input = new InputElement(opts, this)
		return this._registerInput(input, opts.presetId)
	}

	/**
	 * Adds a new {@link InputBezier} to the folder: a cubic bézier curve editor whose value is
	 * `[x1, y1, x2, y2]`, the arguments of CSS `cubic-bezier()`.  Also takes a
	 * `'cubic-bezier(...)'` string or a CSS easing keyword like `'ease-out'`.
	 * @example
	 * ```ts
	 * const ease = gui.addBezier('ease', [0.16, 1, 0.3, 1])
	 * ease.on('change', ([x1, y1, x2, y2]) => console.log(x1, y1, x2, y2))
	 * ```
	 */
	addBezier(
		title: string,
		value?: BezierValue | BezierString,
		options?: Partial<BezierInputOptions>,
	): InputBezier {
		const opts = this._resolveOpts(title, value as BezierValue | undefined, options)
		const input = new InputBezier(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	/**
	 * Binds an {@link InputBezier} to the curve at the target object's key.  The field keeps the
	 * shape it started in -- an `[x1, y1, x2, y2]` array stays an array, and a string is written
	 * back as a `cubic-bezier()` string.
	 * @example
	 * ```ts
	 * const params = { ease: 'cubic-bezier(0.4, 0, 0.2, 1)' }
	 * gui.bindBezier(params, 'ease')
	 * ```
	 */
	bindBezier<K extends PropertyKey, T extends Record<K, BezierValue | number[] | string>>(
		target: T,
		key: K,
		options?: Partial<BezierInputOptions>,
	): InputBezier {
		const opts = this._resolveBinding(target, key, options)
		return this.addBezier(opts.title, opts.value as BezierValue, opts)
	}

	/**
	 * Adds a new {@link InputGradient} to the folder: a gradient editor whose value is a list of
	 * `{ offset, color }` stops, sorted by `offset` (`0..1`).  Also takes bare colours, spaced
	 * evenly.
	 * @example
	 * ```ts
	 * const heat = gui.addGradient('heat', ['#3b82f6', '#eab308', '#ef4444'])
	 * heat.on('change', stops => (el.style.background = gradientToString(stops)))
	 * ```
	 */
	addGradient(
		title: string,
		value?: ReadonlyArray<GradientStopLike>,
		options?: Partial<GradientInputOptions>,
	): InputGradient {
		const opts = this._resolveOpts(title, value as GradientValue | undefined, options)
		const input = new InputGradient(opts, this)
		return this._registerInput(input, opts.presetId)
	}
	/**
	 * Binds an {@link InputGradient} to the stops at the target object's key.  The field is written
	 * back as `{ offset, color }` stops.
	 * @example
	 * ```ts
	 * const theme = { usage: [{ offset: 0, color: '#3b82f6' }, { offset: 1, color: '#ef4444' }] }
	 * gui.bindGradient(theme, 'usage')
	 * ```
	 */
	bindGradient<K extends PropertyKey, T extends Record<K, ReadonlyArray<GradientStopLike>>>(
		target: T,
		key: K,
		options?: Partial<GradientInputOptions>,
	): InputGradient {
		const opts = this._resolveBinding(target, key, options)
		return this.addGradient(opts.title, opts.value as GradientValue, opts)
	}
	//#endregion Adders

	//#region Helpers ························································¬

	/**
	 * Does validation / error handling.
	 * If no title was provided, this method will also assign the binding key to the title.
	 * @returns The processed options.
	 */
	private _validateBinding<T extends InputOptions>(options: T, validate?: boolean): T {
		options.title ??= options.binding?.key

		// Some (hopefully) helpful error handling.
		if (validate) {
			const b = options.binding
			let value = options.value

			if (!value) {
				value = b?.target[b?.key]
			}

			if (!value) {
				if (b) {
					let err = false

					if (typeof b.target === 'undefined') {
						err = true
						console.error(
							`\x1b[96mgooey\x1b[39m ~ \x1b[91mError\x1b[39m Binding "target" is undefined:`,
							b,
						)
					}

					if (typeof b.key === 'undefined') {
						err = true
						console.error(
							`\x1b[96mgooey\x1b[39m ~ \x1b[91mError\x1b[39m Binding "key" is undefined:`,
							b,
						)
					}

					if (typeof b.target[b.key] === 'undefined') {
						err = true
						console.error(
							`\x1b[96mgooey\x1b[39m ~ \x1b[91mError\x1b[39m The provided binding key \x1b[33m"${b.key}"\x1b[39m does not exist on provided \x1b[33mtarget\x1b[39m:`,
							b,
						)
					}

					if (err) {
						throw new Error(
							'gooey ~ Failed to bind input to the provided target object.',
							{
								cause: options,
							},
						)
					}
				} else {
					throw new Error('gooey ~ No value or binding provided.', { cause: options })
				}
			}
		}

		return options
	}

	private _createInput<TOptions extends InputOptions>(options: TOptions): ValidInput {
		this._log.fn('#createInput').debug(this)
		const type = this._resolveType(options)
		options = this._validateBinding(options, false)

		switch (type) {
			case 'InputText':
				return new InputText(options as TextInputOptions, this)
			case 'InputNumber':
				return new InputNumber(options as NumberInputOptions, this)
			case 'InputColor':
				return new InputColor(options as ColorInputOptions, this)
			case 'InputSelect':
				return new InputSelect(options as SelectInputOptions<Option<any>>, this)
			case 'InputButton':
				return new InputButton(options as ButtonInputOptions, this)
			case 'InputSwitch':
				return new InputSwitch(options as SwitchInputOptions, this)
			case 'InputButtonGrid':
				return new InputButtonGrid(options as ButtonGridInputOptions, this)
			case 'InputArray':
				return new InputArray(options as ArrayInputOptions, this)
			case 'InputBezier':
				return new InputBezier(options as BezierInputOptions, this)
			case 'InputGradient':
				return new InputGradient(options as GradientInputOptions, this)
		}

		throw new Error('Invalid input type: ' + type + ' for options: ' + options)
	}

	private _resolveBinding<
		TTarget extends Record<string, any> = Record<string, any>,
		TKey extends keyof TTarget = keyof TTarget,
		TValue extends TTarget[TKey] = TTarget[TKey],
		TOptions extends InputOptions = InputOptions,
		TResolvedOptions = Partial<TOptions> & {
			title: string
			value: TValue
			presetId: string
			binding: {
				target: TTarget
				key: TKey
				initial: TValue
			}
		},
	>(target: TTarget, key: TKey, options: Partial<TOptions> | undefined = {}): TResolvedOptions {
		const title = options.title ?? (key as string)
		const opts = this._resolveOpts(title, target[key], options)

		opts.binding = { target, key, initial: opts.value }
		const res = this._validateBinding(opts, true)

		return res as TResolvedOptions
	}

	/**
	 * Attempts to determine the type of input to create based on the provided options.
	 */
	private _resolveType(options: any): InputType {
		this._log.fn('resolveType').debug({ options, this: this })
		let value = options.value ?? options.binding?.target[options.binding!.key]

		if ('onClick' in options) {
			return 'InputButton'
		}

		// A curve is a 4-number array (or a string) like any other -- only an explicit type says bezier.
		if (options.__type === 'BezierInputOptions') {
			return 'InputBezier'
		}

		// Stops are an array of objects like any other -- only an explicit type says gradient.
		if (options.__type === 'GradientInputOptions') {
			return 'InputGradient'
		}

		// Check for inline { value, options } pattern before other checks.
		if (
			value &&
			typeof value === 'object' &&
			!Array.isArray(value) &&
			'value' in value &&
			'options' in value
		) {
			return 'InputSelect'
		}

		if (('options' in options && Array.isArray(options.options)) || isLabeledOption(value)) {
			value ??= options.options[0]
			options.value ??= value
			return 'InputSelect'
		}

		switch (typeof value) {
			case 'boolean': {
				// todo:
				// We need some way to differentiate between a switch and a checkbox once the checkbox is added.
				// ^ Why do we need a checkbox?
				return 'InputSwitch'
			}
			case 'number': {
				return 'InputNumber'
			}
			case 'string': {
				if (isColorFormat(value)) return 'InputColor'
				// todo:
				// Could detect CSS units like `rem` and `-5px 0 0 3px` for an advanced `CSSTextInput` or something.
				// Or like a "TextComponents" input that can have any number of "components" (like a color picker, number, select, etc) inside a string.
				return 'InputText'
			}
			case 'function': {
				return 'InputButton'
			}
			case 'object': {
				if (Array.isArray(value)) {
					// Check if explicit select options are provided
					if ('options' in options && Array.isArray(options.options)) {
						return 'InputSelect'
					}
					// Default to InputArray for data arrays
					return 'InputArray'
				}
				if (isColor(value)) {
					return 'InputColor'
				}
				if (isLabeledOption(value)) {
					return 'InputSelect'
				}

				console.log(r(dim('Offending input options:')), options)
				console.log(r(dim('Offending value:')), value)

				throw new Error('Failed to resolve object value to the corresponding input type.', {
					cause: { options, value },
				})
			}
			default: {
				console.log(r(dim('Offending input options:')), options)
				console.log(r(dim('Offending value:')), value)

				throw new Error(
					'Failed to resolve the input type for the provided options and value.',
					{ cause: { options, value } },
				)
			}
		}
	}
	//#endregion Helpers
	//#endregion Input Generators

	//#region Elements ···········································································¬

	private _createElement(opts: FolderOptions | GooeyOptions): HTMLDivElement {
		this._log.fn('#createElement').debug({ el: opts.container, this: this })
		if (this.isRoot) {
			const width = (opts as GooeyOptions).width
			return create('div', {
				id: `gooey-root_${this.id}`,
				classes: ['gooey-root', 'gooey-folder', 'closed'],
				parent: select(opts.container)[0],
				style: width ? { width } : undefined,
			})
		}

		return create('div', {
			parent: this.parentFolder.elements.content,
			classes: ['gooey-folder', 'closed'],
		})
	}

	private _createElements(element: HTMLElement): FolderElements {
		this._log.fn('#createElements').debug({ element, this: this })
		const header = create('div', {
			parent: element,
			classes: ['gooey-header'],
		})
		header.addEventListener('pointerdown', this._onHeaderPointerdown)

		const title = create('div', {
			parent: header,
			classes: ['gooey-title'],
			textContent: titleText(this.title),
		})

		const toolbar = create('div', {
			parent: header,
			classes: ['gooey-toolbar'],
		})

		const contentWrapper = create('div', {
			classes: ['gooey-content-wrapper'],
			parent: element,
		})
		const content = create('div', {
			classes: ['gooey-content'],
			parent: contentWrapper,
		})

		return {
			header,
			toolbar: { container: toolbar },
			title,
			contentWrapper,
			content,
		}
	}
	//#endregion Elements

	//#region Graphics ···········································································¬

	private async _createGraphics(headerless = false): Promise<void> {
		if (this.isRootFolder()) return
		this._log.fn('createGraphics').debug({ this: this })

		if (!this.isRootFolder()) {
			this.graphics = { icon: createFolderSvg(this) }
			this.elements.header.prepend(this.graphics.icon)

			if (!headerless) {
				this.initialHeaderHeight ??= this._resolveHeaderHeight()
				this.graphics.connector = createFolderConnector(this, this.graphics.icon)
				animateConnector(this, this.closed.value ? 'close' : 'open')
			}
		}
	}

	private _resolveHeaderHeight(): number {
		let height = 16 * 1.75
		const wrapper = this.root?.gooey?.wrapper
		if (!wrapper) {
			throw new Error('No wrapper found!  This should never happen...')
		}
		const prop = getComputedStyle(wrapper).getPropertyValue('--gooey-header_height')
		if (prop.endsWith('px')) {
			height = parseFloat(prop)
		} else if (prop.endsWith('em')) {
			let fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
			height = parseFloat(prop) * fontSize
		}
		return height
	}

	// todo - Add `hue` to the `Theme` interface and make it easily customizable.
	get hue(): number {
		const localIndex = this.parentFolder.children.indexOf(this)

		//- Breaks if another folder other than the Settings Folder is added as a built-in...!
		const i = this.parentFolder.isRootFolder() ? localIndex - 1 : localIndex

		// Don't count the root folder.
		const depth = this._depth - 1

		if (depth === 0) {
			return i * 30
		} else {
			return this.parentFolder.hue + i * -20
		}
	}

	get scrollHeight(): number {
		let height = this.element.scrollHeight
		height += this.elements.header.scrollHeight
		for (const child of this.allChildren) {
			height += child.scrollHeight
			height += this.elements.header.scrollHeight
		}
		return height
	}

	#timeout?: ReturnType<typeof setTimeout>
	#first = true
	private _refreshIcon(): void {
		this._log.fn('#refreshIcon').debug(this)

		// Really don't love this...
		if (this.graphics) {
			defer(() => {
				clearTimeout(this.#timeout)

				this.#timeout = setTimeout(() => {
					const svg = createFolderSvg(this)

					// todo - sup with this replacing itself twice?
					this.graphics?.icon.replaceWith(svg)
					if (this.graphics) this.graphics.icon = svg

					if (this.#first) {
						this.graphics?.connector?.update()
						this.#first = false
					} else {
						this.graphics?.connector?.update()
					}
				}, 1)
			})
		}
	}
	//#endregion Graphics

	disposed = false
	dispose(): void {
		if (this.disposed && DEV) {
			this._log.fn('dispose').debug('Already disposed.', this)
			return
		}
		this.elements.header.removeEventListener('click', this.toggle)
		this.elements.header.removeEventListener('pointerdown', this._onHeaderPointerdown)

		this.element.remove()
		// Its subscriptions (a child gooey's on the shared themer among them) would otherwise keep
		// the disposed folder, its DOM, and everything it holds reachable for the page's life.
		this.evm.clear()

		this.macro?.dispose()

		for (const input of this.inputs.values()) {
			input.dispose()
		}

		for (const child of this.children) {
			child.dispose()
		}

		try {
			this.parentFolder.children.splice(this.parentFolder.children.indexOf(this), 1)
		} catch (err) {
			this._log.fn('dispose').error('Error removing folder from parent', { err })
		}

		this.disposed = true
	}

	/**
	 * Add a button to the folder's toolbar.
	 */
	addToolbarButton(config: ToolbarButtonConfig): ToolbarButton {
		return new ToolbarButton(this, config)
	}

	/**
	 * Gives the folder a macro: one slider in its header that sweeps its inputs, and its child
	 * folders', between two captured looks.  A folder has one; adding another replaces it.
	 * @example
	 * ```ts
	 * const glow = gui.addFolder('glow')
	 * glow.addMacro() // empty until both ends are captured at the panel
	 * ```
	 */
	addMacro(config?: FolderMacroConfig): FolderMacro {
		this.macro?.dispose()
		this.macro = new FolderMacro(this, config)
		return this.macro
	}
}

//#region Type Tests ·············································································¬

// const testTargetInferer = <T>(_target: T): InferTarget<T> => {
// 	return {} as InferTarget<T>
// }

// const testTarget = {
// 	// number
// 	foo: 5,
// 	// text
// 	bar: 'baz',
// 	// switch
// 	baz: false,
// 	// select
// 	qux: [1, 2, 3],
// 	// nested
// 	quux: { a: 'a', b: 'b' },
// 	// color
// 	quuz: new Color('red'),
// 	// nested
// 	parent: {
// 		child: 'foo',
// 	},
// }

// interface ExpectedTargetInference {
// 	foo: InputNumber
// 	bar: InputText
// 	baz: InputSwitch
// 	qux: InputSelect<number>
// 	quux: {
// 		a: InputText
// 		b: InputText
// 	}
// 	quuz: InputColor
// 	parent: {
// 		child: InputText
// 	}
// }

// function test() {
// 	const inference: ExpectedTargetInference = testTargetInferer(testTarget)
// 	inference // works!

// 	const gui = {} as Gooey

// 	const bindManyTest = gui.bindMany(testTarget, {
// 		foo: { min: 0, max: 10, step: 1 },
// 		parent: {
// 			child: { title: 'Child' },
// 		},
// 	})
// 	bindManyTest
// }
// test
//#endregion
