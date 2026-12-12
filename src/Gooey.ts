import type { WindowInstance, WindowManagerOptions } from './shared/WindowManager'
import type { ThemeDefinition, ThemeMode } from './styles/themer/types'
import type {
	ThemerOptions,
	ThemerPerformanceOptions,
	ThemerShadowLayers,
} from './styles/themer/Themer'
import type { FolderOptions, FolderPreset } from './Folder'
import type { ResizableOptions } from './shared/resizable'
import type { DraggableOptions } from './shared/draggable'
import type { Placement } from './shared/place'

import theme_default from './styles/themes/vanilla'
import theme_scout from './styles/themes/scout'
import theme_flat from './styles/themes/flat'
import style from './styles/gooey-css'

import { WindowManager, WINDOWMANAGER_DEFAULTS } from './shared/WindowManager'
import { persist, type PersistedValue } from './shared/persist'
import { safeStorage } from './shared/safeStorage'
import { deepMergeOpts } from './shared/deepMergeOpts'
import { resolveOpts } from './shared/resolveOpts'
import { PresetManager } from './PresetManager'
import { Themer } from './styles/themer/Themer'
import settingsIcon from './svg/settings-icon'
import { GUI_VARS } from './styles/GOOEY_VARS'
import { UndoManager } from './UndoManager'
import { select } from './shared/select'
import { nanoid } from './shared/nanoid'
import { Logger } from './shared/logger'
import { create } from './shared/create'
import { isEditableTextTarget } from './shared/keys'
import { place } from './shared/place'
import { Folder } from './Folder'

//#region Types ························································································¬

export type GooeyShadowLayers = ThemerShadowLayers

export type GooeyPerformanceOptions = ThemerPerformanceOptions

type GooeyTheme = 'vanilla' | 'flat' | 'scout' | (string & {})

/** Sides and corners passed through to the root window's resize grabbers. */
export type GooeyResizableOptions = Partial<Pick<ResizableOptions, 'sides' | 'corners'>>

export interface GooeyElements {
	root: HTMLElement
	container: HTMLElement
	wrapper: HTMLElement
	settingsFolder: Folder
}

export interface GooeyOptions {
	__type: 'GooeyOptions'

	/**
	 * The title of the Gooey.
	 * @default 'gooey'
	 */
	title: string

	/**
	 * Defines which properties to persist in localStorage, and under which
	 * key, if any.  If `true`, the {@link GUI_STORAGE_DEFAULTS} will be used.
	 * If `false`, no state will be persisted.
	 * @default true
	 */
	storage: boolean | Partial<GooeyStorageOptions>

	/**
	 * The container to append the gooey to.
	 * @default 'body'
	 */
	// container: HTMLElement
	container: string | HTMLElement | 'document' | 'body'

	/**
	 * Whether the gooey is draggable.
	 * @default true
	 */
	draggable: boolean

	/**
	 * Whether the gooey is resizable. `true` and `false` enable or disable resizing with the
	 * default left/right grabbers. An object enables resizing and lets you override
	 * {@link GooeyResizableOptions.sides|sides} and {@link GooeyResizableOptions.corners|corners}
	 * on those grabbers.
	 * @default true
	 */
	resizable: boolean | GooeyResizableOptions

	/**
	 * Called when the root window's close button is clicked. When omitted, no close button is
	 * shown.
	 */
	onClose?: () => void

	/**
	 * The title of the theme to use for the gooey.  To add your own themes,
	 * use {@link GooeyOptions.themes|themes}.  Ignored under {@link parentGooey} — a child
	 * follows the parent's theme.
	 * @default 'vanilla'
	 */
	theme: GooeyTheme

	/**
	 * The themes available to the gooey.
	 * @defaultValue [ {@link theme_default|default}, {@link theme_flat|flat}, {@link theme_scout|scout} ]
	 */
	themes: ThemeDefinition[]

	/**
	 * The initial {@link Themer.mode|theme mode}.
	 * @default 'dark'
	 */
	themeMode: 'light' | 'dark' | 'system'

	/**
	 * The gooey's initial position on the screen.  If `undefined`, the gooey will
	 * be placed in the top-right corner of the screen.
	 *
	 * This value can either be a {@link Placement} string, or an object with
	 * `x` and `y` properties representing the position in pixels.
	 * @default 'top-right'
	 */
	position: Placement | { x: number; y: number }

	/**
	 * The margin in pixels to apply to the placement.  Can be a number
	 * to apply the same margin to both x and y, or an object with x
	 * and y properties to apply different margins to each axis.
	 * @default 16
	 */
	margin: number | { x?: number; y?: number }

	/**
	 * The initial width of the gooey in pixels.
	 *
	 * @remarks This can also be set by overriding the `--gooey-root_width` CSS custom property on
	 * the {@link Gooey.element} element `.gooey-root`, which is responsible for the root width.
	 *
	 * A {@link GooeyOptions.minWidth|minWidth} / {@link GooeyOptions.maxWidth|maxWidth} given
	 * explicitly wins over this.  Without one, a `width` below the default minimum lowers that
	 * minimum so the gooey can actually be as narrow as it was asked to be.
	 * @default undefined
	 */
	width?: number

	/**
	 * The narrowest the gooey may be, as a resize floor and a css `min-width` on
	 * {@link Gooey.element}.  A number is pixels, a string is passed through as a css length
	 * (`'12rem'`, `'30%'`), and `'none'` leaves it unbounded.
	 *
	 * @remarks Writes the `--gooey-root_min-width` custom property inline on `.gooey-root`, so it
	 * survives a theme or mode change.  When omitted, the `:where(.gooey-root)` default in
	 * `gooey.scss` (`20rem`) applies.
	 * @default undefined
	 */
	minWidth?: number | string

	/**
	 * The widest the gooey may be, as a resize ceiling and a css `max-width` on
	 * {@link Gooey.element}.  A number is pixels, a string is passed through as a css length, and
	 * `'none'` leaves it unbounded -- which is what a gooey used as a window rather than a control
	 * panel usually wants, since the default `35rem` silently stops a drag at 560px.
	 *
	 * @remarks Writes the `--gooey-root_max-width` custom property inline on `.gooey-root`, so it
	 * survives a theme or mode change.  When omitted, the `:where(.gooey-root)` default in
	 * `gooey.scss` (`35rem`) applies.
	 * @default undefined
	 */
	maxWidth?: number | string

	/**
	 * The tallest the gooey's content may grow before it scrolls, as a css `max-height` on the
	 * root content element.  A number is pixels, a string is passed through as a css length
	 * (`'90vh'`), and `'none'` leaves it unbounded.
	 *
	 * @remarks This caps the scrolling content, not the header -- the root itself is
	 * `height: fit-content`, and the resize grabbers are left/right only.  Writes the
	 * `--gooey-root_max-height` custom property inline on `.gooey-root`, so it survives a theme or
	 * mode change.  When omitted, the `:where(.gooey-root)` default in `gooey.scss` (`90vh`)
	 * applies.
	 * @default undefined
	 */
	maxHeight?: number | string

	/**
	 * The initial expanded state of the gooey.
	 * @default false
	 */
	closed: boolean

	/**
	 * The initial hidden state of the gooey.
	 * @default false
	 */
	hidden?: boolean

	/**
	 * Presets to make available in the gooey.
	 * @default []
	 */
	presets?: GooeyPreset[]

	/**
	 * The default preset to load when the gooey is created, or the initial gooey state if undefined.
	 * @default undefined
	 */
	defaultPreset?: GooeyPreset

	/**
	 * A unique id for the gooey's root element.
	 * @default {@link nanoid}
	 */
	id?: string

	/**
	 * Whether to load the default font for use.  Set to `false` if you're overwriting
	 * the `--gooey-font-family` variable in your theme.
	 * @default true
	 */
	loadDefaultFont?: boolean

	/**
	 * Any {@link FolderOptions} for the builtin global settings folder.  It also accepts 2
	 * additional settings, `uiFolder` and `presetsFolder`, which are {@link FolderOptions}
	 * for the 2 sub-folders.
	 * @default { closed: true }
	 *
	 * `false` hides the settings folder and omits the toolbar's settings button, for a gooey
	 * used as a plain window rather than a control panel.  The folder itself is still built, so
	 * the {@link Gooey.themer|themer} and {@link Gooey.presetManager|preset manager} behave
	 * exactly as they otherwise would -- there is simply no way in.
	 */
	settingsFolder?:
		| false
		| (Partial<FolderOptions> & {
				uiFolder?: Partial<FolderOptions>
				presetsFolder?: Partial<FolderOptions>
		  })

	/**
	 * Another {@link Gooey} to share a {@link WindowManager} and {@link Themer} with.  Child
	 * gooeys stack against their parent instead of floating in a z-order of their own, and
	 * follow its theme.  Each still keeps its own {@link GooeyOptions.storage|storage} key, so
	 * position and size persist per window.
	 *
	 * Disposing a child leaves the parent's window manager and themer alone.
	 *
	 * @default undefined
	 */
	parentGooey?: Gooey

	/**
	 * An offset to apply to the initial position of the gooey.
	 * @default { x: 0, y: 0 }
	 */
	offset?: { x?: number; y?: number }

	/**
	 * Initial performance toggles for shadows and backdrop blur. Stored values from
	 * {@link GooeyStorageOptions.performance|storage.performance} win when persistence is on.
	 * @default { shadows: 4, blur: true }
	 */
	performance?: GooeyPerformanceOptions
}

export interface GooeyOptionsInternal extends GooeyOptions {
	/**
	 * todo - this needs to be public, maybe as `GooeyOptions.parentGooey` so the user doesn't
	 * todo - have to think about the window manager?
	 * @internal
	 */
	_windowManager?: WindowManager

	/**
	 * @internal
	 */
	_themer?: Themer
}

/**
 * Defines which properties to persist in localStorage, and under which
 * key.
 * @example
 * // defaults:
 * {
 *   key: 'gooey',
 *   closed: true,
 *   theme: true,
 *   presets: true,
 *   position: false,
 *   size: false,
 * }
 */
export interface GooeyStorageOptions {
	__type: 'GooeyStorageOptions'

	/**
	 * Prefix to use for localStorage keys.
	 *
	 * @remarks The provided string is prepended to the gooey's title, lowercased, and hyphens
	 * are replaced with spaces.  For example, a gooey titled `"Foo Bar"` is stored as
	 * `"foo-bar::gooey"`.
	 *
	 * @default "default"
	 */
	key: string

	/**
	 * Whether to persist the folder's expanded state.
	 * @default true
	 */
	closed?: boolean

	/**
	 * Whether to persist the theme.
	 * @default true
	 */
	theme?: boolean

	/**
	 * Whether to persist the gooey's position.
	 * @default false
	 */
	position?: boolean

	/**
	 * Whether to persist the gooey's size.
	 * @default false
	 */
	size?: boolean

	/**
	 * Whether to persist the gooey's presets.
	 * @default true
	 */
	presets?: boolean

	/**
	 * Whether to persist {@link GooeyPerformanceOptions|performance} (shadow layers and blur).
	 * @default true
	 */
	performance?: boolean
}

export interface GooeyPreset {
	__type: 'GooeyPreset'
	__version: string | number
	id: string
	title: string
	data: FolderPreset
}
//#endregion

//#region Constants ····················································································¬

export const GUI_STORAGE_DEFAULTS: GooeyStorageOptions = {
	__type: 'GooeyStorageOptions',
	key: 'default',
	closed: true,
	theme: true,
	presets: true,
	position: false,
	size: false,
	performance: true,
} as const

/**
 * The default {@link WindowManagerOptions} for a {@link Gooey}'s
 * {@link Gooey.windowManager|window manager}.  These are handled internally via the private
 * {@link GooeyOptionsInternal._windowManager|gooey options}.
 * @internal
 */
export const GUI_WINDOWMANAGER_DEFAULTS = {
	__type: 'WindowManagerOptions',
	preserveZ: false,
	zFloor: 0,
	bounds: undefined,
	obstacles: undefined,
	resizable: {
		grabberSize: 9,
		color: 'var(--bg-d)',
		sides: ['right', 'left'],
		corners: [],
	},
	draggable: {
		bounds: undefined,
		classes: {
			default: 'gooey-draggable',
			dragging: 'gooey-dragging',
			cancel: 'gooey-cancel',
			dragged: 'gooey-dragged',
		},
	},
} as const satisfies WindowManagerOptions

/**
 * The default values for {@link GooeyOptions}.
 */
export const GUI_DEFAULTS = {
	__type: 'GooeyOptions',
	title: 'gooey',
	storage: true,
	closed: false,
	position: 'top-right',
	margin: 16,
	container: 'body',
	theme: 'vanilla',
	themeMode: 'dark',
	themes: [theme_default, theme_flat, theme_scout],
	resizable: true,
	draggable: true,
	loadDefaultFont: true,
	settingsFolder: {
		closed: true as boolean,
		uiFolder: { closed: true, presetId: 'gooey_settings__ui_folder' },
		presetsFolder: { closed: true, presetId: 'gooey_settings__presets_folder' },
	},
	offset: { x: 0, y: 0 },
} as const satisfies GooeyOptions

/**
 * Methods inherited from {@link Folder} to forward to the gooey.
 * @remarks Gooey _used to_ extend {@link Folder}, but that caused more problems than it solved...
 */
// prettier-ignore
const FORWARDED_METHODS = ['on', 'add', 'addMany', 'addButtonGrid', 'addSelect', 'addButton', 'addText', 'addNumber', 'addSwitch', 'addColor', 'addArray', 'addElement', 'addBezier', 'addGradient', 'bind', 'bindMany', 'bindButtonGrid', 'bindSelect', 'bindButton', 'bindText', 'bindNumber', 'bindSwitch', 'bindColor', 'bindArray', 'bindBezier', 'bindGradient', 'open', 'close', 'show', 'hide', 'toggle', 'toggleHidden'] as const satisfies Array<keyof Folder>;
//#endregion

export interface Gooey extends Pick<Folder, (typeof FORWARDED_METHODS)[number]> {}

/**
 * A customizable GUI toolkit for quickly creating interactive controls panels.
 */
export class Gooey {
	__type = 'Gooey' as const

	id = nanoid()
	folder: Folder

	elements: GooeyElements

	/**
	 * The initial options passed to the gooey.
	 */
	opts: GooeyOptions & { storage: GooeyStorageOptions | false }

	/**
	 * The {@link PresetManager} instance for the gooey.
	 */
	presetManager!: PresetManager

	/**
	 * Whether any of the inputs have been changed from their default values in the active preset.
	 */
	dirty = false

	/**
	 * A transparent (display:contents) wrapper for the Gooey.  Used for the global style variables.
	 */
	wrapper!: HTMLElement

	/**
	 * The main div containing the a Gooey — specifically, the {@link Folder.element}.
	 */
	container!: HTMLElement

	/**
	 * The {@link UndoManager} instance for the gooey, handling undo/redo functionality.
	 * @internal
	 */
	_undoManager = new UndoManager()

	/**
	 * Cmd/Ctrl+Z undoes and Cmd+Shift+Z / Ctrl+Y redoes gooey's history, from anywhere on the
	 * page -- except where the key is already spoken for: a handler nearer the target claimed it
	 * (`defaultPrevented`, i.e. a code editor with its own undo model), or focus is in a text
	 * field, whose native undo belongs to the person typing.  Gooey's own number field is the
	 * exception: the browser doesn't undo its arrow, spinner or wheel steps, and every one of them
	 * is already in gooey's history.
	 * @internal
	 */
	private _handleUndoRedo = (e: KeyboardEvent): void => {
		if (e.defaultPrevented || e.altKey) return
		if (isEditableTextTarget(e) && !isGooeyNumberField(e)) return
		const key = e.key?.toLowerCase()
		if (globalThis.navigator?.userAgent?.match(/mac/i)) {
			if (e.metaKey && key === 'z') {
				e.preventDefault()
				e.shiftKey ? this._undoManager.redo() : this._undoManager.undo()
			}
		} else if (e.ctrlKey) {
			if (key === 'z') {
				e.preventDefault()
				e.shiftKey ? this._undoManager.redo() : this._undoManager.undo()
			}

			if (key === 'y') {
				e.preventDefault()
				this._undoManager.redo()
			}
		}
	}

	themer: Themer
	// themeEditor?: ThemeEditor
	windowManager?: WindowManager
	moveTo: (position: { x: number; y: number }) => void = () => {}
	moveBy: (delta: { x?: number; y?: number }) => void = () => {}

	/**
	 * `false` if this {@link Gooey}'s {@link WindowManager} belongs to an existing, external
	 * instance _(i.e. a separate {@link Gooey} instance or custom {@link WindowManager})_.  The
	 * {@link WindowManager} will be disposed when this {@link Gooey} is disposed.
	 * @internal
	 */
	private _isWindowManagerOwner = false
	/** Takes this gooey's window out of a shared {@link WindowManager} it doesn't own. @internal */
	private _leaveWindowManager?: () => void
	/** {@link GooeyOptions.settingsFolder}, with the `false` case narrowed away. */
	private _settingsFolderOpts?: Exclude<GooeyOptions['settingsFolder'], false>

	private _isThemerOwner = false
	private _log: Logger
	private _closedMap: PersistedValue<Record<string, boolean>>
	private static _initialized = false

	constructor(title?: string, options?: Partial<GooeyOptions>)
	constructor(options?: Partial<GooeyOptions>, never?: never)
	constructor(
		titleOrOptions?: string | Partial<GooeyOptions>,
		options = {} as Partial<GooeyOptions>,
	) {
		//#region Setup ················································································¬

		if (!Gooey._initialized && globalThis.document) {
			Gooey._initialized = true
			const sheet = new CSSStyleSheet()
			sheet.replaceSync(style)
			globalThis.document.adoptedStyleSheets.push(sheet)
		}

		const initialOptions =
			typeof titleOrOptions === 'string'
				? {
						...options,
						title: titleOrOptions,
					}
				: (titleOrOptions ?? {})

		const opts = deepMergeOpts([GUI_DEFAULTS, initialOptions], {
			concatArrays: false,
		}) as GooeyOptions

		opts.container ??= document.body

		opts.offset ??= { x: 0, y: 0 }
		if (initialOptions.offset?.x) opts.offset.x = initialOptions.offset.x
		if (initialOptions.offset?.y) opts.offset.y = initialOptions.offset.y

		if (typeof opts.storage === 'object') {
			opts.storage = Object.assign({}, GUI_STORAGE_DEFAULTS, opts.storage)
		}

		let storageKey = ''
		const storageOpts = resolveOpts(opts.storage, GUI_STORAGE_DEFAULTS)
		if (!storageOpts) {
		} else {
			storageKey = `${storageOpts.key}::${opts.title?.toLowerCase().replaceAll(/\s/g, '-')}`
			opts.storage = {
				...storageOpts,
				key: storageKey,
			}
		}

		this.opts = opts as GooeyOptions & { storage: GooeyStorageOptions | false }

		// `parentGooey` is the public door onto the internal options the shared paths below
		// already read -- an explicit `_windowManager` / `_themer` still wins.
		if (this.opts.parentGooey) {
			const internal = this.opts as GooeyOptionsInternal
			internal._windowManager ??= this.opts.parentGooey.windowManager
			internal._themer ??= this.opts.parentGooey.themer
		}

		this._log = new Logger(`Gooey ${this.opts.title}`, { fg: 'palevioletred' })

		if (this.opts.loadDefaultFont !== false) {
			this._loadFonts()
		}

		this.elements ??= {} as GooeyElements

		this.container = select(this.opts.container)[0]
		this.elements.container = this.container

		this.wrapper = create('div', {
			classes: ['gooey-wrapper'],
			style: {
				display: 'contents',
			},
		})
		this.elements.wrapper = this.wrapper
		this.wrapper.style.visibility = 'hidden'
		this.container.append(this.wrapper)

		this._closedMap = persist(`${storageKey || `gooey::${this.opts.title}`}::closed-map`, {})
		this._closedMap

		this.folder = new Folder({
			...this.opts,
			__type: 'FolderOptions',
			container: this.wrapper,
			// @ts-expect-error @internal
			gooey: this,
			presetId: this.opts.title,
		})

		// Poor-mans inheritance...
		for (const key of FORWARDED_METHODS) {
			// @ts-expect-error - ¯\_(ツ)_/¯
			this[key] = this.folder[key].bind(this.folder)
		}

		addEventListener('keydown', this._handleUndoRedo)
		//#endregion

		const settingsOpts = opts.settingsFolder === false ? undefined : opts.settingsFolder
		this._settingsFolderOpts = settingsOpts

		let updateIcon = () => {}
		if (settingsOpts) {
			const settingsButton = this._createSettingsButton(
				this.folder.elements.toolbar.container,
			)
			this.folder.elements.toolbar.settingsButton = settingsButton.button
			updateIcon = settingsButton.updateIcon
		}

		if (opts.onClose) {
			this.folder.elements.toolbar.closeButton = this._createCloseButton(
				this.folder.elements.toolbar.container,
				opts.onClose,
			)
		}

		let settingsFolderClosed = GUI_DEFAULTS.settingsFolder.closed
		// Use localstorage, if enabled.
		if (typeof opts.storage === 'object' && opts.storage.closed !== false) {
			settingsFolderClosed = this._closedMap.value['gooey_settings'] ?? true
		} else if (settingsOpts?.closed) {
			settingsFolderClosed = settingsOpts.closed
		}

		this.elements.settingsFolder = this.addFolder('gooey_settings_folder', {
			// @ts-expect-error @internal
			_headerless: true,
			...settingsOpts,
			closed: settingsFolderClosed,
			saveable: false,
			undoable: false,
			presetId: 'gooey_settings',
			// Built either way, so the themer and preset manager are unchanged -- with no
			// button in the toolbar there's simply no way into it.
			hidden: opts.settingsFolder === false,
		})
		this.elements.settingsFolder.element.classList.add(
			'gooey-settings-folder',
			'gooey-folder-alt',
		)
		updateIcon()
		this.elements.settingsFolder.element.style.setProperty('order', '-99') // todo - sup with this?

		const sharedThemer = (this.opts as GooeyOptionsInternal)._themer
		if (sharedThemer) {
			this.themer = sharedThemer
			// A themer writes only onto the targets it knows about; a shared one was built
			// around someone else's wrapper.
			sharedThemer.attach(this.wrapper)
		} else {
			this.themer = this._createThemer(this.elements.settingsFolder)!
			this._isThemerOwner = true
		}
		// The themer stamps theme, mode, and performance attrs on its targets (including the wrapper);
		// the root is this gooey's to stamp (`.gooey-root[theme]` / `[mode]`).
		const reflect = () => {
			this.folder.element.setAttribute('theme', this.themer.theme.value.title)
			this.folder.element.setAttribute('mode', this.themer.activeMode)
		}
		reflect()
		this.folder.evm.add(this.themer.theme.subscribe(reflect))
		this.folder.evm.add(this.themer.mode.subscribe(reflect))
		this.presetManager = this._createPresetManager(this.elements.settingsFolder)

		this.windowManager ??= this._createWindowManager(this.opts, this.opts.storage)

		this._revealing = true
	}

	get title(): string {
		return this.folder.title
	}
	set title(v: string) {
		this.folder.title = v
	}

	get closed(): Folder['closed'] {
		return this.folder.closed
	}

	get hidden(): boolean {
		return this.folder.hidden
	}

	get inputs() {
		return this.folder.inputs
	}
	get allInputs() {
		// todo - Really don't love this.
		return new Map(
			[...this.folder.allInputs.entries()].filter(
				// Filter out the global settings,
				([k]) => !k.match(/gooey_settings/) && k !== 'theme' && k !== 'mode',
			),
		)
	}

	get window(): WindowInstance | undefined {
		return this.windowManager?.windows.get(this.folder.element.id)
	}

	/**
	 * The active theme's title.  Setting it switches the {@link themer} — shared by every
	 * gooey under the same {@link GooeyOptions.parentGooey|parentGooey}.
	 */
	get theme(): GooeyTheme {
		return this.themer.theme.value.title
	}
	set theme(title: GooeyTheme) {
		const theme = this.themer.getTheme(title)
		if (!theme) {
			this._log.error(`theme "${title}" not found`, { themes: this.themer.themes.value })
			return
		}
		this.themer.theme.set(theme)
	}

	/**
	 * The root {@link folder} {@link Folder.element|element}.
	 */
	get element(): HTMLElement {
		return this.folder.element
	}

	/**
	 * The position of the window relative to the {@link container}.
	 */
	get position() {
		return this.window?.draggableInstance?.position ?? { x: 0, y: 0 }
	}
	set position(v: { x: number; y: number }) {
		this.window?.draggableInstance?.moveTo(v)
	}

	/**
	 * The narrowest the gooey may be.  See {@link GooeyOptions.minWidth}.
	 */
	get minWidth(): string {
		return this._readRootVar('min-width')
	}
	set minWidth(v: number | string) {
		this._writeRootVar('min-width', v)
	}

	/**
	 * The widest the gooey may be.  See {@link GooeyOptions.maxWidth}.
	 */
	get maxWidth(): string {
		return this._readRootVar('max-width')
	}
	set maxWidth(v: number | string) {
		this._writeRootVar('max-width', v)
	}

	/**
	 * The tallest the gooey's content may grow before it scrolls.  See
	 * {@link GooeyOptions.maxHeight}.
	 */
	get maxHeight(): string {
		return this._readRootVar('max-height')
	}
	set maxHeight(v: number | string) {
		this._writeRootVar('max-height', v)
	}

	/** Live {@link GooeyPerformanceOptions|performance} toggles for shadows and blur. */
	get performance(): GooeyPerformanceOptions {
		return { shadows: this.themer.shadows.value, blur: this.themer.blur.value }
	}
	set performance(v: GooeyPerformanceOptions) {
		let touched = false
		if (v.shadows !== undefined) {
			this.themer.shadows.set(v.shadows)
			touched = true
		}
		if (v.blur !== undefined) {
			this.themer.blur.set(v.blur)
			touched = true
		}
		if (touched && this.themer.initialized) this.themer.applyPerformanceAttrs()
	}

	private _readRootVar(name: 'min-width' | 'max-width' | 'max-height'): string {
		const inline = this.folder.element.style.getPropertyValue(`--gooey-root_${name}`)
		if (inline) return inline.trim()
		if (!globalThis.window) return ''
		return getComputedStyle(this.folder.element).getPropertyValue(`--gooey-root_${name}`).trim()
	}

	private _writeRootVar(
		name: 'min-width' | 'max-width' | 'max-height',
		value: number | string,
	): void {
		// Inline on `.gooey-root`, never the wrapper -- the themer rewrites every var it owns on
		// the wrapper on every apply, so a mode flip would undo it.
		this.folder.element.style.setProperty(
			`--gooey-root_${name}`,
			typeof value === 'number' ? `${value}px` : value,
		)
	}

	revealTimeout: ReturnType<typeof setTimeout> | undefined
	revealIdle: ReturnType<typeof requestIdleCallback> | undefined

	public addFolder(title: string, options?: Partial<FolderOptions>) {
		return this.folder.addFolder(title, {
			...options,
			// @ts-expect-error @internal
			gooey: this,
		})
	}

	/**
	 * Saves the current gooey state as a preset.
	 */
	save(
		/**
		 * The title of the preset.
		 */
		title: string,
		/**
		 * A unique id for the preset.
		 * @defaultValue {@link nanoid|nanoid(10)}
		 */
		id = nanoid(10),
		version?: string,
	) {
		this._log.fn('save').debug({ title, id })
		const preset: GooeyPreset = {
			__type: 'GooeyPreset',
			__version: version ?? this.presetManager.__version,
			id,
			title,
			data: this.folder.save(),
		} as const

		return preset
	}

	/**
	 * Loads a given preset into the gooey, updating all inputs.
	 *
	 * A load records no undo step, and the inputs' own commits as it sets them are dropped until
	 * the microtask after.  A person's pick in the preset menu is the undoable load, and the
	 * {@link PresetManager} records it.
	 */
	load(preset: GooeyPreset | Record<string, any>) {
		this._log.fn('load').debug({ preset })

		// todo - this isn't working, it's being unset immediately somewhere...
		this.dirty = false

		this._undoManager.lockedExternally = true
		try {
			this.folder.load(preset.data)
		} finally {
			// Scheduled even when the load throws, or the history would stay locked for good.
			Promise.resolve().then(() => {
				this._undoManager.lockedExternally = false
			})
		}
	}

	private _loadFonts() {
		const fredoka = new FontFace(
			'fredoka',
			`url(${encodeURI?.(
				'https://cdn.jsdelivr.net/fontsource/fonts/fredoka:vf@latest/latin-wdth-normal.woff2',
			)})`,
			{
				style: 'normal',
				display: 'auto',
				weight: '300 700',
				stretch: '75% 125%',
				unicodeRange:
					'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
			},
		)

		fredoka.load().then(font => {
			// @ts-expect-error - ¯\_(ツ)_/¯
			document.fonts.add(font)
		})

		const Inconsolata = new FontFace(
			'Inconsolata',
			`url(${encodeURI?.(
				'https://cdn.jsdelivr.net/fontsource/fonts/inconsolata:vf@latest/latin-wdth-normal.woff2',
			)})`,
			{
				style: 'normal',
				display: 'auto',
				weight: '300 700',
				stretch: '75% 125%',
				unicodeRange:
					'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
			},
		)

		Inconsolata.load().then(font => {
			// @ts-expect-error - ¯\_(ツ)_/¯
			document.fonts.add(font)
		})
	}

	private _createThemer(folder: Folder) {
		this._log.fn('createThemer').debug({ folder })
		let finalThemer = undefined as Themer | undefined
		const themer = (this.opts as GooeyOptionsInternal)._themer
		const storage = this.opts.storage
		const persistPerf =
			storage !== false &&
			(typeof storage !== 'object' || storage.performance !== false)
		const themerOptions: Partial<ThemerOptions> = {
			localStorageKey: this.opts.storage ? this.opts.storage.key + '::themer' : undefined,
			mode: this.opts.themeMode,
			autoInit: !this.themer,
			persistent: !!(this.opts.storage && this.opts.storage.theme),
			persistPerformance: persistPerf,
			...(this.opts.performance !== undefined ? { performance: this.opts.performance } : {}),
			themes: this.opts.themes,
			theme: this.opts.themes.find(t => t.title === this.opts.theme),
			vars: GUI_VARS,
		}

		if (themer) {
			finalThemer = themer
		} else {
			// Vars land on the wrapper so a consumer's own var on `.gooey-root` shadows them.
			finalThemer = new Themer(this.wrapper, themerOptions)
		}

		const uiFolder = folder.addFolder(
			'ui',
			Object.assign(
				{},
				GUI_DEFAULTS.settingsFolder.uiFolder,
				this._settingsFolderOpts?.uiFolder,
				{ presetId: 'gooey_settings__ui_folder' },
			),
		)

		if (folder) {
			const themeInput = uiFolder.addSelect('theme', {
				value: finalThemer.theme.value,
				options: finalThemer.themes.value,
				// }, { labelKey: 'title' })
			})

			// The panel's own setting, like the mode buttons beside it: undo is for the person's values.
			themeInput._undoable = false

			// By title: the themer's current copy of the theme, which a consumer may have replaced in
			// `themes` (a live-synced palette).  Nothing when that title is already the active one:
			// the picker showing a switch made elsewhere fires this too, and re-setting the stored
			// copy then would drop a draft the theme editor is previewing under the same title.
			themeInput.on('change', v => {
				if (v.title === finalThemer.theme.value.title) return
				finalThemer.theme.set(finalThemer.getTheme(v.title) ?? v)
			})

			// The picker follows the themer, so a theme switched or saved elsewhere (the theme
			// editor, a consumer's `gooey.theme = …`) is listed and shown without a reload.
			const showActive = () => {
				const title = finalThemer.theme.value.title
				if (themeInput.selected.value.label === title) return
				const option = themeInput.options.find(o => o.label === title)
				if (option) themeInput.select(option)
			}
			uiFolder.evm.add(
				finalThemer.themes.subscribe(themes => {
					themeInput.options = themes
					showActive()
				}),
			)
			uiFolder.evm.add(finalThemer.theme.subscribe(showActive))

			const modeButtons = uiFolder.addButtonGrid(
				'mode',
				[
					['light', 'dark', 'system'].map(m => ({
						text: m,
						onClick: () => finalThemer?.mode.set(m as ThemeMode),
						active: () => finalThemer?.mode.value === m,
					})),
				],
				{
					presetId: uiFolder.presetId + '__mode_buttons',
					applyActiveClass: true,
				},
			)
			uiFolder.evm.add(
				finalThemer.mode.subscribe(v => {
					modeButtons.setActive(v)
				}),
			)

			const shadowsInput = uiFolder.addNumber('shadows', finalThemer.shadows.value, {
				min: 0,
				max: 4,
				step: 1,
				presetId: `${uiFolder.presetId}__shadows`,
			})
			shadowsInput.on('change', v => {
				// Clamped in Themer's shadows state setter; number input is wider than ThemerShadowLayers.
				finalThemer.shadows.set(v as ThemerShadowLayers)
			})
			uiFolder.evm.add(
				finalThemer.shadows.subscribe(layers => {
					if (shadowsInput.state.value !== layers) {
						shadowsInput.state.set(layers)
						shadowsInput.refresh()
					}
				}),
			)

			const blurInput = uiFolder.addSwitch('blur', finalThemer.blur.value, {
				presetId: `${uiFolder.presetId}__blur`,
			})
			blurInput.on('change', v => finalThemer.blur.set(v))
			uiFolder.evm.add(
				finalThemer.blur.subscribe(on => {
					if (blurInput.state.value !== on) {
						blurInput.state.set(on)
						blurInput.refresh(on)
					}
				}),
			)
		}

		return finalThemer
	}

	private _createSettingsButton(parent: HTMLElement): {
		button: HTMLButtonElement
		updateIcon: () => void
	} {
		const button = create('button', {
			parent,
			classes: ['gooey-toolbar-item', 'gooey-settings-button'],
			attributes: { 'aria-label': 'Settings' },
			innerHTML: settingsIcon,
			tooltip: {
				text: () => {
					return this.elements.settingsFolder?.closed.value
						? 'Open Settings'
						: 'Close Settings'
				},
				placement: 'right',
				offsetX: '.5rem',
				delay: 250,
				delayOut: 0,
				hideOnClick: true,
				style: this._getStyles,
			},
		})

		const updateIcon = () => {
			this.folder.elements.toolbar.settingsButton?.classList.toggle(
				'open',
				!this.elements.settingsFolder.closed.value,
			)
		}

		button.addEventListener('click', () => {
			this.elements.settingsFolder.toggle()

			updateIcon()

			if (this.folder.closed) this.folder.open()
		})

		return { button, updateIcon }
	}

	private _createCloseButton(parent: HTMLElement, onClose: () => void): HTMLButtonElement {
		const button = create('button', {
			parent,
			classes: ['gooey-toolbar-item', 'gooey-close-button', 'gooey-cancel'],
			attributes: { 'aria-label': 'Close' },
			innerHTML: /*html*/ `
				<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<line x1="18" y1="6" x2="6" y2="18"></line>
					<line x1="6" y1="6" x2="18" y2="18"></line>
				</svg>
			`.replaceAll(/\t|\n/g, ''),
			tooltip: {
				text: 'close',
				// The header's last item: a tooltip to the right would leave the window.
				placement: 'top',
				delay: 250,
				delayOut: 0,
				hideOnClick: true,
				style: this._getStyles,
			},
		})

		button.addEventListener('click', e => {
			e.stopPropagation()
			e.preventDefault()
			onClose()
		})

		return button
	}

	private _createPresetManager(settingsFolder: Folder): PresetManager {
		const { presets, defaultPreset, storage } = this.opts
		let localStorageKey: string | undefined
		if (typeof storage === 'object' && storage.presets) {
			localStorageKey = storage.key + '::presets'
		}

		let closed = GUI_DEFAULTS.settingsFolder.presetsFolder.closed

		if (this._settingsFolderOpts?.presetsFolder?.closed) {
			closed = this._settingsFolderOpts.presetsFolder.closed
		}

		return new PresetManager(this, settingsFolder, {
			presets,
			defaultPreset,
			localStorageKey,
			folderOptions: {
				...this._settingsFolderOpts?.presetsFolder,
				closed,
			},
		})
	}

	/**
	 * Writes {@link GooeyOptions.width|width} and the sizing limits onto `.gooey-root`.  An
	 * explicit limit always wins; `width` only lowers a `min-width` still left at its default.
	 */
	private _applyRootSizing(): void {
		const { width, minWidth, maxWidth, maxHeight } = this.opts

		if (typeof minWidth !== 'undefined') this.minWidth = minWidth
		if (typeof maxWidth !== 'undefined') this.maxWidth = maxWidth
		if (typeof maxHeight !== 'undefined') this.maxHeight = maxHeight

		if (typeof width === 'undefined') return

		this.folder.element.style.width = `${width}px`

		// A width narrower than the default floor lowers it -- otherwise the gooey silently
		// renders wider than it was asked to be.  An explicit `minWidth` is the user's call.
		if (typeof minWidth === 'undefined' && globalThis.window) {
			const currentMinWidth = parseFloat(getComputedStyle(this.folder.element).minWidth)
			if (currentMinWidth && width < currentMinWidth) {
				this.minWidth = width
			}
		}
	}

	private _createWindowManager(
		options: Partial<GooeyOptions>,
		storageOpts: typeof this.opts.storage,
	): WindowManager {
		if (this.windowManager) return this.windowManager // ??

		let dragOpts = undefined as Partial<DraggableOptions> | undefined
		if (this.opts.draggable) {
			dragOpts = Object.assign({}, GUI_WINDOWMANAGER_DEFAULTS.draggable, {
				handle: this.folder.elements.header,
				position: this.opts.position,
				localStorageKey: storageOpts && storageOpts.key ? storageOpts.key : undefined,
				bounds: this.container,
			} as DraggableOptions)

			if (storageOpts && storageOpts.position === false) {
				dragOpts.localStorageKey = undefined
			}
		}

		let resizeOpts = undefined as Partial<ResizableOptions> | undefined
		const resizable = this.opts.resizable
		if (resizable) {
			resizeOpts = Object.assign({}, GUI_WINDOWMANAGER_DEFAULTS.resizable)
			if (typeof resizable === 'object') Object.assign(resizeOpts, resizable)
			resizeOpts.bounds = this.container

			resizeOpts.localStorageKey =
				storageOpts && storageOpts.key ? storageOpts.key : undefined
			if (storageOpts && storageOpts.size === false) {
				resizeOpts.localStorageKey = undefined
			}
		}

		// Sizing binds a non-resizable gooey too, so it runs outside the `resizeOpts` guard.  It
		// also has to run before the window manager adds the element, since the resizer reads the
		// node's computed min/max at init.
		this._applyRootSizing()

		if (resizeOpts && this.opts.width) {
			resizeOpts.initialSize = { width: this.opts.width }
		}

		// Use the provided window manager if it's an instance.
		if ((options as GooeyOptionsInternal)?._windowManager instanceof WindowManager) {
			const windowManager = (options as GooeyOptionsInternal)._windowManager!

			const { window, destroy } = windowManager.add(this.folder.element, {
				id: this.id,
				// `?? false`: an undefined here resolves to the manager's defaults, which turns a
				// `draggable: false` gooey into one whose whole root is the drag handle.
				resizable: resizeOpts ?? false,
				draggable: dragOpts ?? false,
				storageId: storageOpts ? storageOpts.key : undefined,
			})

			// A shared manager's windows are still movable by their own gooey -- without these
			// the no-op defaults stay, and `moveTo` silently does nothing on every child.
			this.moveTo = window.moveTo
			this.moveBy = window.moveBy
			// The manager outlives this gooey, so its entry has to be taken out by hand: left in,
			// it keeps the window's drag/resize observers live on a detached element.
			this._leaveWindowManager = destroy

			return windowManager
		}

		const windowManagerOpts = resolveOpts<WindowManagerOptions>(
			{
				...GUI_WINDOWMANAGER_DEFAULTS,
				draggable: dragOpts,
				resizable: resizeOpts,
			},
			WINDOWMANAGER_DEFAULTS,
		)

		this._log
			.fn('_createWindowManager')
			.debug({ windowManagerOpts, options, opts: this.opts, dragOpts, resizeOpts })

		// `?? false`, as above: undefined means "the defaults" to the window manager, so a gooey
		// built with `draggable: false` captured every pointerdown on its root and swallowed the
		// click on each input's reset button.
		const windowManager = new WindowManager({
			...windowManagerOpts,
			draggable: dragOpts ?? false,
			resizable: resizeOpts ?? false,
		})
		this._isWindowManagerOwner = true

		const { window } = windowManager.add(this.folder.element, {
			// The rest of the options will be inherited from the WindowManager instance.
			id: this.id,
			storageId: storageOpts ? storageOpts.key : undefined,
		})

		this.moveTo = window.moveTo
		this.moveBy = window.moveBy

		return windowManager
	}

	private _revealing: boolean = false
	private _repositionTimeout: ReturnType<typeof setTimeout> | undefined
	refreshPosition() {
		this._log.fn('refreshPosition')

		requestAnimationFrame(() => {
			clearTimeout(this._repositionTimeout)
			this._repositionTimeout = setTimeout(() => {
				this._log.fn('refreshPosition').debug('Calling _updatePosition()')
				this._updatePosition()

				if (this._revealing) {
					this._revealing = false
					// Now that we're in position and inputs are loaded, we can animate-in.
					this.wrapper.style.visibility = 'visible'
					this.folder.element.animate([{ opacity: 0 }, { opacity: 1 }], {
						fill: 'none',
						duration: 150,
					})
				}
			}, 100)
		})
	}

	/**
	 * Resolves and sets the position of the root Gooey {@link element}.
	 * This function calculates the correct position based on the specified options,
	 * container bounds, and storage settings. It then updates the position of the
	 * draggable instance if necessary.d
	 */
	private _updatePosition() {
		if (!this.container || !this.wrapper) return

		const rect = this.element.getBoundingClientRect()

		if (typeof this.opts.position === 'string') {
			// A placement is the first-open default. Once a position has been persisted, the
			// draggable restored it at construction and the placement must not overwrite it --
			// this runs on every reveal, so without the check the gooey snapped home on reload.
			const stored = this.window?.draggableInstance?.opts.localStorageKey
			if (stored && safeStorage.getItem(stored).ok) return

			const bounds = this.container.getBoundingClientRect()
			if (!bounds) {
				console.error('Invalid bounds:', this.opts.container)
				throw new Error('Invalid container.')
			}

			const placementPosition = place(rect, this.opts.position, {
				bounds,
				margin: this.opts.margin,
				offset: this.opts.offset,
			})

			const win = this.window
			if (win?.draggableInstance) {
				win.draggableInstance.position = placementPosition
			}
		}
	}

	/**
	 * todo - Add the public resolved vars to `Themer` and remove this.
	 * @internal
	 */
	private _getStyles = (): Record<string, string> => {
		return {
			'--fg-a': this.wrapper?.style.getPropertyValue('--gooey-fg-a'),
			'--bg-a': this.wrapper?.style.getPropertyValue('--gooey-bg-a'),
			'--bg-b': this.wrapper?.style.getPropertyValue('--gooey-bg-b'),
			'--font-a': this.wrapper?.style.getPropertyValue('--gooey-font-family'),
			'--shadow-lightness': this.wrapper?.style.getPropertyValue('--gooey-shadow-lightness'),
		}
	}

	dispose = (): void => {
		this._log.fn('dispose').debug(this)
		removeEventListener('keydown', this._handleUndoRedo)
		this.folder?.elements.toolbar.closeButton?.remove()
		if (this.folder) this.folder.elements.toolbar.closeButton = undefined
		if (this._isThemerOwner) {
			this.themer?.dispose()
		} else {
			this.themer?.detach(this.wrapper)
		}
		if (this._isWindowManagerOwner) {
			this.windowManager?.dispose()
		} else {
			this._leaveWindowManager?.()
			this._leaveWindowManager = undefined
		}
		this.presetManager?.folder?.dispose()
		this.elements.settingsFolder?.dispose()
		this.folder?.dispose()
	}
}

/** `true` when a key comes from a gooey number field (`.gooey-controller-number`). */
function isGooeyNumberField(e: Event): boolean {
	const target = e.composedPath?.()[0] ?? e.target
	return (
		target instanceof HTMLInputElement && target.classList.contains('gooey-controller-number')
	)
}
