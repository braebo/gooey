/**
 * The data half of a folder macro: one slider that sweeps a folder's inputs between two captured
 * looks, `a` at 0 and `b` at 1.  Everything here is plain data and pure functions, so the saved
 * shape can be relied on before any slider exists.
 *
 * @module
 */

import { sampleGradient } from './InputGradient'

/** A value a macro can carry: a number, a list of numbers, or anything that can only switch. */
export type MacroValue = number | readonly number[] | string | boolean | null

/**
 * What a macro maps: for each input key, its value at `0` and its value at `1`.  The pair says
 * nothing about how to get from one to the other; the values' own types decide that (see
 * {@link macroValueAt}), so a curve or a third look can be added later without changing this.
 */
export type MacroMapping = Record<string, readonly [a: MacroValue, b: MacroValue]>

/** What a macro saves: where its thumb sits, and what it maps.  `mapping` is empty until both looks are captured. */
export interface MacroState {
	t: number
	mapping: MacroMapping
}

const clamp01 = (t: number) => (Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0)

const isNumberList = (v: unknown): v is readonly number[] =>
	Array.isArray(v) && v.every(n => typeof n === 'number')

/** A colour a macro blends.  The `#` is required, so a select option like `facade` stays a word. */
const isHex = (v: unknown): v is string =>
	typeof v === 'string' && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)

/** Whether two values are the same look, numbers within `epsilon`. */
export function macroValuesEqual(x: MacroValue, y: MacroValue, epsilon = 1e-9): boolean {
	if (typeof x === 'number' && typeof y === 'number') return Math.abs(x - y) <= epsilon
	if (isNumberList(x) && isNumberList(y)) {
		return x.length === y.length && x.every((n, i) => Math.abs(n - y[i]) <= epsilon)
	}
	if (isHex(x) && isHex(y)) return x.toLowerCase() === y.toLowerCase()
	return x === y
}

/**
 * Whether a pair can blend, or can only switch.  Numbers blend, lists of numbers of one length
 * blend, and two `#` colours blend; everything else switches.
 */
export function macroBlends(a: MacroValue, b: MacroValue): boolean {
	if (typeof a === 'number' && typeof b === 'number') return true
	if (isNumberList(a) && isNumberList(b)) return a.length === b.length
	return isHex(a) && isHex(b)
}

/**
 * One input's value at `t` (clamped to `0..1`).  A pair that blends is interpolated, colours the
 * way a gradient input blends its stops; a pair that can't (a switch, a select) holds `a` below
 * the halfway point and `b` from it on.
 */
export function macroValueAt(a: MacroValue, b: MacroValue, t: number): MacroValue {
	t = clamp01(t)
	if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t
	if (isNumberList(a) && isNumberList(b) && a.length === b.length) {
		return a.map((n, i) => n + (b[i] - n) * t)
	}
	if (isHex(a) && isHex(b)) {
		if (t === 0) return a
		if (t === 1) return b
		return sampleGradient(
			[
				{ offset: 0, color: a },
				{ offset: 1, color: b },
			],
			t,
		)
	}
	return t < 0.5 ? a : b
}

/**
 * The mapping between two captured looks: every key both hold whose value differs.  A key only
 * one look has is left out, because there's nothing to sweep it to.
 */
export function captureMacro(
	a: Readonly<Record<string, MacroValue>>,
	b: Readonly<Record<string, MacroValue>>,
): MacroMapping {
	const mapping: MacroMapping = {}
	for (const key of Object.keys(a)) {
		if (!(key in b)) continue
		if (macroValuesEqual(a[key], b[key])) continue
		mapping[key] = [a[key], b[key]]
	}
	return mapping
}

/** Every mapped input's value at `t`. */
export function macroAt(mapping: Readonly<MacroMapping>, t: number): Record<string, MacroValue> {
	const out: Record<string, MacroValue> = {}
	for (const key of Object.keys(mapping)) {
		const [a, b] = mapping[key]
		out[key] = macroValueAt(a, b, t)
	}
	return out
}

/**
 * The mapped keys whose live value is no longer what the macro at `t` would set, which is how a
 * slider knows its thumb has stopped describing the look.  A key missing from `current` isn't
 * counted.  `epsilon` should cover the rounding an input does to its own step, and can be given
 * per key.
 */
export function macroDrift(
	mapping: Readonly<MacroMapping>,
	t: number,
	current: Readonly<Record<string, MacroValue>>,
	epsilon: number | ((key: string) => number) = 1e-6,
): string[] {
	const want = macroAt(mapping, t)
	const eps = typeof epsilon === 'function' ? epsilon : () => epsilon
	return Object.keys(want).filter(
		key => key in current && !macroValuesEqual(want[key], current[key], eps(key)),
	)
}

/** Whether a mapping has anything to sweep, so an empty macro can look empty. */
export function macroIsSet(mapping: Readonly<MacroMapping>): boolean {
	return Object.keys(mapping).length > 0
}
