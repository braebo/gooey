import { UndoManager } from "./UndoManager.js";
import { Folder, FolderOptions, FolderPreset } from "./Folder.js";
import { ValidInput } from "./inputs/Input.js";
import { ResizableOptions } from "./shared/resizable.js";
import { Placement } from "./shared/place.js";
import { WindowInstance, WindowManager } from "./shared/WindowManager.js";
import { Theme, ThemeDefinition } from "./styles/themer/types.js";
import { Themer, ThemerPerformanceOptions, ThemerShadowLayers } from "./styles/themer/Themer.js";
import { PresetManager } from "./PresetManager.js";

//#region src/Gooey.d.ts
type GooeyShadowLayers = ThemerShadowLayers;
type GooeyPerformanceOptions = ThemerPerformanceOptions;
type GooeyTheme = 'vanilla' | 'flat' | 'scout' | (string & {});
/** Sides and corners passed through to the root window's resize grabbers. */
type GooeyResizableOptions = Partial<Pick<ResizableOptions, 'sides' | 'corners'>>;
interface GooeyElements {
  root: HTMLElement;
  container: HTMLElement;
  wrapper: HTMLElement;
  settingsFolder: Folder;
}
interface GooeyOptions {
  __type: 'GooeyOptions';
  /**
   * The title of the Gooey.
   * @default 'gooey'
   */
  title: string;
  /**
   * Defines which properties to persist in localStorage, and under which
   * key, if any.  If `true`, the {@link GUI_STORAGE_DEFAULTS} will be used.
   * If `false`, no state will be persisted.
   * @default true
   */
  storage: boolean | Partial<GooeyStorageOptions>;
  /**
   * The container to append the gooey to.
   * @default 'body'
   */
  container: string | HTMLElement | 'document' | 'body';
  /**
   * Whether the gooey is draggable.
   * @default true
   */
  draggable: boolean;
  /**
   * Whether the gooey is resizable. `true` and `false` enable or disable resizing with the
   * default left/right grabbers. An object enables resizing and lets you override
   * {@link GooeyResizableOptions.sides|sides} and {@link GooeyResizableOptions.corners|corners}
   * on those grabbers.
   * @default true
   */
  resizable: boolean | GooeyResizableOptions;
  /**
   * Called when the root window's close button is clicked. When omitted, no close button is
   * shown.
   */
  onClose?: () => void;
  /**
   * The title of the theme to use for the gooey.  To add your own themes,
   * use {@link GooeyOptions.themes|themes}.  Ignored under {@link parentGooey} — a child
   * follows the parent's theme.
   * @default 'vanilla'
   */
  theme: GooeyTheme;
  /**
   * The themes available to the gooey.
   * @defaultValue [ {@link theme_default|default}, {@link theme_flat|flat}, {@link theme_scout|scout} ]
   */
  themes: ThemeDefinition[];
  /**
   * The initial {@link Themer.mode|theme mode}.
   * @default 'dark'
   */
  themeMode: 'light' | 'dark' | 'system';
  /**
   * The gooey's initial position on the screen.  If `undefined`, the gooey will
   * be placed in the top-right corner of the screen.
   *
   * This value can either be a {@link Placement} string, or an object with
   * `x` and `y` properties representing the position in pixels.
   * @default 'top-right'
   */
  position: Placement | {
    x: number;
    y: number;
  };
  /**
   * The margin in pixels to apply to the placement.  Can be a number
   * to apply the same margin to both x and y, or an object with x
   * and y properties to apply different margins to each axis.
   * @default 16
   */
  margin: number | {
    x?: number;
    y?: number;
  };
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
  width?: number;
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
  minWidth?: number | string;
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
  maxWidth?: number | string;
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
  maxHeight?: number | string;
  /**
   * The initial expanded state of the gooey.
   * @default false
   */
  closed: boolean;
  /**
   * The initial hidden state of the gooey.
   * @default false
   */
  hidden?: boolean;
  /**
   * Presets to make available in the gooey.
   * @default []
   */
  presets?: GooeyPreset[];
  /**
   * The default preset to load when the gooey is created, or the initial gooey state if undefined.
   * @default undefined
   */
  defaultPreset?: GooeyPreset;
  /**
   * A unique id for the gooey's root element.
   * @default {@link nanoid}
   */
  id?: string;
  /**
   * Whether to load the default font for use.  Set to `false` if you're overwriting
   * the `--gooey-font-family` variable in your theme.
   * @default true
   */
  loadDefaultFont?: boolean;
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
  settingsFolder?: false | (Partial<FolderOptions> & {
    uiFolder?: Partial<FolderOptions>;
    presetsFolder?: Partial<FolderOptions>;
  });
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
  parentGooey?: Gooey;
  /**
   * An offset to apply to the initial position of the gooey.
   * @default { x: 0, y: 0 }
   */
  offset?: {
    x?: number;
    y?: number;
  };
  /**
   * Initial performance toggles for shadows, backdrop blur and an opaque panel. Stored values
   * from {@link GooeyStorageOptions.performance|storage.performance} win when persistence is on.
   * @default { shadows: 4, blur: true, opaque: false }
   */
  performance?: GooeyPerformanceOptions;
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
interface GooeyStorageOptions {
  __type: 'GooeyStorageOptions';
  /**
   * Prefix to use for localStorage keys.
   *
   * @remarks The provided string is prepended to the gooey's title, lowercased, and hyphens
   * are replaced with spaces.  For example, a gooey titled `"Foo Bar"` is stored as
   * `"foo-bar::gooey"`.
   *
   * @default "default"
   */
  key: string;
  /**
   * Whether to persist the folder's expanded state.
   * @default true
   */
  closed?: boolean;
  /**
   * Whether to persist the theme.
   * @default true
   */
  theme?: boolean;
  /**
   * Whether to persist the gooey's position.
   * @default false
   */
  position?: boolean;
  /**
   * Whether to persist the gooey's size.
   * @default false
   */
  size?: boolean;
  /**
   * Whether to persist the gooey's presets.
   * @default true
   */
  presets?: boolean;
  /**
   * Whether to persist {@link GooeyPerformanceOptions|performance} (shadow layers, blur and opaque).
   * @default true
   */
  performance?: boolean;
}
interface GooeyPreset {
  __type: 'GooeyPreset';
  __version: string | number;
  id: string;
  title: string;
  data: FolderPreset;
}
declare const GUI_STORAGE_DEFAULTS: GooeyStorageOptions;
/**
 * The default {@link WindowManagerOptions} for a {@link Gooey}'s
 * {@link Gooey.windowManager|window manager}.  These are handled internally via the private
 * {@link GooeyOptionsInternal._windowManager|gooey options}.
 * @internal
 */
declare const GUI_WINDOWMANAGER_DEFAULTS: {
  readonly __type: "WindowManagerOptions";
  readonly preserveZ: false;
  readonly zFloor: 0;
  readonly bounds: undefined;
  readonly obstacles: undefined;
  readonly resizable: {
    readonly grabberSize: 9;
    readonly color: "var(--bg-d)";
    readonly sides: ["right", "left"];
    readonly corners: [];
  };
  readonly draggable: {
    readonly bounds: undefined;
    readonly classes: {
      readonly default: "gooey-draggable";
      readonly dragging: "gooey-dragging";
      readonly cancel: "gooey-cancel";
      readonly dragged: "gooey-dragged";
    };
  };
};
/**
 * The default values for {@link GooeyOptions}.
 */
declare const GUI_DEFAULTS: {
  readonly __type: "GooeyOptions";
  readonly title: "gooey";
  readonly storage: true;
  readonly closed: false;
  readonly position: "top-right";
  readonly margin: 16;
  readonly container: "body";
  readonly theme: "vanilla";
  readonly themeMode: "dark";
  readonly themes: [Theme, Theme, Theme];
  readonly resizable: true;
  readonly draggable: true;
  readonly loadDefaultFont: true;
  readonly settingsFolder: {
    readonly closed: boolean;
    readonly uiFolder: {
      readonly closed: true;
      readonly presetId: "gooey_settings__ui_folder";
    };
    readonly presetsFolder: {
      readonly closed: true;
      readonly presetId: "gooey_settings__presets_folder";
    };
  };
  readonly offset: {
    readonly x: 0;
    readonly y: 0;
  };
};
/**
 * Methods inherited from {@link Folder} to forward to the gooey.
 * @remarks Gooey _used to_ extend {@link Folder}, but that caused more problems than it solved...
 */
declare const FORWARDED_METHODS: ["on", "add", "addMany", "addButtonGrid", "addSelect", "addButton", "addText", "addNumber", "addSwitch", "addColor", "addArray", "addElement", "addBezier", "addGradient", "bind", "bindMany", "bindButtonGrid", "bindSelect", "bindButton", "bindText", "bindNumber", "bindSwitch", "bindColor", "bindArray", "bindBezier", "bindGradient", "open", "close", "show", "hide", "toggle", "toggleHidden"];
interface Gooey extends Pick<Folder, (typeof FORWARDED_METHODS)[number]> {}
/**
 * A customizable GUI toolkit for quickly creating interactive controls panels.
 */
declare class Gooey {
  __type: "Gooey";
  id: string;
  folder: Folder;
  elements: GooeyElements;
  /**
   * The initial options passed to the gooey.
   */
  opts: GooeyOptions & {
    storage: GooeyStorageOptions | false;
  };
  /**
   * The {@link PresetManager} instance for the gooey.
   */
  presetManager: PresetManager;
  /**
   * Whether any of the inputs have been changed from their default values in the active preset.
   */
  dirty: boolean;
  /**
   * A transparent (display:contents) wrapper for the Gooey.  Used for the global style variables.
   */
  wrapper: HTMLElement;
  /**
   * The main div containing the a Gooey — specifically, the {@link Folder.element}.
   */
  container: HTMLElement;
  /**
   * The {@link UndoManager} instance for the gooey, handling undo/redo functionality.
   * @internal
   */
  _undoManager: UndoManager;
  /**
   * Cmd/Ctrl+Z undoes and Cmd+Shift+Z / Ctrl+Y redoes gooey's history, from anywhere on the
   * page -- except where the key is already spoken for: a handler nearer the target claimed it
   * (`defaultPrevented`, i.e. a code editor with its own undo model), or focus is in a text
   * field, whose native undo belongs to the person typing.  Gooey's own number field is the
   * exception: the browser doesn't undo its arrow, spinner or wheel steps, and every one of them
   * is already in gooey's history.
   * @internal
   */
  private _handleUndoRedo;
  themer: Themer;
  windowManager?: WindowManager;
  moveTo: (position: {
    x: number;
    y: number;
  }) => void;
  moveBy: (delta: {
    x?: number;
    y?: number;
  }) => void;
  /**
   * `false` if this {@link Gooey}'s {@link WindowManager} belongs to an existing, external
   * instance _(i.e. a separate {@link Gooey} instance or custom {@link WindowManager})_.  The
   * {@link WindowManager} will be disposed when this {@link Gooey} is disposed.
   * @internal
   */
  private _isWindowManagerOwner;
  /** Takes this gooey's window out of a shared {@link WindowManager} it doesn't own. @internal */
  private _leaveWindowManager?;
  /** {@link GooeyOptions.settingsFolder}, with the `false` case narrowed away. */
  private _settingsFolderOpts?;
  private _isThemerOwner;
  private _log;
  private _closedMap;
  private static _initialized;
  constructor(title?: string, options?: Partial<GooeyOptions>);
  constructor(options?: Partial<GooeyOptions>, never?: never);
  get title(): string;
  set title(v: string);
  get closed(): Folder['closed'];
  get hidden(): boolean;
  get inputs(): Map<string, ValidInput>;
  get allInputs(): Map<string, ValidInput>;
  get window(): WindowInstance | undefined;
  /**
   * The active theme's title.  Setting it switches the {@link themer} — shared by every
   * gooey under the same {@link GooeyOptions.parentGooey|parentGooey}.
   */
  get theme(): GooeyTheme;
  set theme(title: GooeyTheme);
  /**
   * The root {@link folder} {@link Folder.element|element}.
   */
  get element(): HTMLElement;
  /**
   * The position of the window relative to the {@link container}.
   */
  get position(): {
    x: number;
    y: number;
  };
  set position(v: {
    x: number;
    y: number;
  });
  /**
   * The narrowest the gooey may be.  See {@link GooeyOptions.minWidth}.
   */
  get minWidth(): string;
  set minWidth(v: number | string);
  /**
   * The widest the gooey may be.  See {@link GooeyOptions.maxWidth}.
   */
  get maxWidth(): string;
  set maxWidth(v: number | string);
  /**
   * The tallest the gooey's content may grow before it scrolls.  See
   * {@link GooeyOptions.maxHeight}.
   */
  get maxHeight(): string;
  set maxHeight(v: number | string);
  /** Live {@link GooeyPerformanceOptions|performance} toggles for shadows, blur and opaque. */
  get performance(): GooeyPerformanceOptions;
  set performance(v: GooeyPerformanceOptions);
  private _readRootVar;
  private _writeRootVar;
  revealTimeout: ReturnType<typeof setTimeout> | undefined;
  revealIdle: ReturnType<typeof requestIdleCallback> | undefined;
  addFolder(title: string, options?: Partial<FolderOptions>): Folder;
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
  id?: string, version?: string): GooeyPreset;
  /**
   * Loads a given preset into the gooey, updating all inputs.
   *
   * A load records no undo step, and the inputs' own commits as it sets them are dropped until
   * the microtask after.  A person's pick in the preset menu is the undoable load, and the
   * {@link PresetManager} records it.
   */
  load(preset: GooeyPreset | Record<string, any>): void;
  private _loadFonts;
  private _createThemer;
  private _createSettingsButton;
  private _createCloseButton;
  private _createPresetManager;
  /**
   * Writes {@link GooeyOptions.width|width} and the sizing limits onto `.gooey-root`.  An
   * explicit limit always wins; `width` only lowers a `min-width` still left at its default.
   */
  private _applyRootSizing;
  private _createWindowManager;
  private _revealing;
  private _repositionTimeout;
  refreshPosition(): void;
  /**
   * Resolves and sets the position of the root Gooey {@link element}.
   * This function calculates the correct position based on the specified options,
   * container bounds, and storage settings. It then updates the position of the
   * draggable instance if necessary.d
   */
  private _updatePosition;
  /**
   * todo - Add the public resolved vars to `Themer` and remove this.
   * @internal
   */
  private _getStyles;
  dispose: () => void;
}
//#endregion
export { GUI_DEFAULTS, GUI_STORAGE_DEFAULTS, GUI_WINDOWMANAGER_DEFAULTS, Gooey, GooeyElements, GooeyOptions, GooeyPerformanceOptions, GooeyPreset, GooeyShadowLayers, GooeyStorageOptions };
//# sourceMappingURL=Gooey.d.ts.map