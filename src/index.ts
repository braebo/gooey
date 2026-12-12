/**
 * @module A modern gooey library for typescript and javascript.
 */

// Core

export type {
	GooeyOptions,
	GooeyStorageOptions,
	GooeyPreset,
	GooeyElements,
	GooeyPerformanceOptions,
	GooeyShadowLayers,
} from './Gooey'
export { Gooey, GUI_DEFAULTS, GUI_STORAGE_DEFAULTS, GUI_WINDOWMANAGER_DEFAULTS } from './Gooey'

export { Folder } from './Folder'

export { ThemeEditor } from './styles/ThemeEditor'

export type { Themer, ThemerOptions } from './styles/themer/Themer'
export type {
	Theme,
	ThemeDefinition,
	ThemeMode,
	ThemeVariant,
	ThemeColors,
	ColorDefinition,
	ColorTheme,
	BaseColors,
	ModeColors,
	VariableDefinition,
	ExtendedVars,
} from './styles/themer/types'

export type { WebMCPOptions, WebMCPHandle } from './webmcp'
export type { WebMCPTool, WebMCPInputSchema, ModelContext } from './modelContext'
export { registerTools, resolveModelContext } from './modelContext'
export { registerWebMCP } from './webmcp'

export type { State } from './shared/state'
export { state } from './shared/state'

export type { ColorFormat, ColorObject, ColorString } from './shared/color/types/colorFormat'
export { Color, isColor, isColorFormat, parseColorFormat } from './shared/color/color'
export type { ColorMode, ColorValue } from './shared/color/color'

export type { InputButtonGrid, ButtonGridInputOptions } from './inputs/InputButtonGrid'
export type { InputSelect, SelectInputOptions } from './inputs/InputSelect'
export type { InputButton, ButtonInputOptions } from './inputs/InputButton'
export type { InputSwitch, SwitchInputOptions } from './inputs/InputSwitch'
export type { InputNumber, NumberInputOptions } from './inputs/InputNumber'
export type { InputColor, ColorInputOptions } from './inputs/InputColor'
export type { InputArray, ArrayInputOptions } from './inputs/InputArray'
export type { InputElement, ElementInputOptions, ElementContent } from './inputs/InputElement'
export type { InputText, TextInputOptions } from './inputs/InputText'
export type {
	InputBezier,
	BezierInputOptions,
	BezierValue,
	BezierString,
	BezierKeyword,
} from './inputs/InputBezier'
export { BEZIER_EASINGS, bezierToString, toBezier } from './inputs/InputBezier'
export { cubicBezier } from './shared/cubicBezier'
export type {
	InputGradient,
	GradientInputOptions,
	GradientValue,
	GradientStop,
	GradientStopLike,
} from './inputs/InputGradient'
export { gradientToString, sampleGradient, toGradient } from './inputs/InputGradient'

// Shared

export type { LoggerOptions, LogLevel } from './shared/logger'
export { Logger, logger } from './shared/logger'

export type { TooltipOptions } from './shared/Tooltip'
export { Tooltip, tooltip, TOOLTIP_DEFAULTS } from './shared/Tooltip'

export type { WindowManagerOptions, WindowInstanceOptions } from './shared/WindowManager'
export {
	WindowManager,
	WindowInstance,
	WINDOWMANAGER_DEFAULTS,
	WINDOWMANGER_STORAGE_DEFAULTS,
} from './shared/WindowManager'

export { FolderMacro, type FolderMacroConfig } from './toolbar/FolderMacro'
export {
	captureMacro,
	macroAt,
	macroBlends,
	macroDrift,
	macroIsSet,
	macroValueAt,
	macroValuesEqual,
	type MacroMapping,
	type MacroState,
	type MacroValue,
} from './inputs/macro'
