//#region src/inputs/macro.d.ts
/**
 * The data half of a folder macro: one slider that sweeps a folder's inputs between two captured
 * looks, `a` at 0 and `b` at 1.  Everything here is plain data and pure functions, so the saved
 * shape can be relied on before any slider exists.
 *
 * @module
 */
/** A value a macro can carry: a number, a list of numbers, or anything that can only switch. */
type MacroValue = number | readonly number[] | string | boolean | null;
/**
 * What a macro maps: for each input key, its value at `0` and its value at `1`.  The pair says
 * nothing about how to get from one to the other; the values' own types decide that (see
 * {@link macroValueAt}), so a curve or a third look can be added later without changing this.
 */
type MacroMapping = Record<string, readonly [a: MacroValue, b: MacroValue]>;
/** What a macro saves: where its thumb sits, and what it maps.  `mapping` is empty until both looks are captured. */
interface MacroState {
  t: number;
  mapping: MacroMapping;
}
/** Whether two values are the same look, numbers within `epsilon`. */
declare function macroValuesEqual(x: MacroValue, y: MacroValue, epsilon?: number): boolean;
/**
 * Whether a pair can blend, or can only switch.  Numbers blend, lists of numbers of one length
 * blend, and two `#` colours blend; everything else switches.
 */
declare function macroBlends(a: MacroValue, b: MacroValue): boolean;
/**
 * One input's value at `t` (clamped to `0..1`).  A pair that blends is interpolated, colours the
 * way a gradient input blends its stops; a pair that can't (a switch, a select) holds `a` below
 * the halfway point and `b` from it on.
 */
declare function macroValueAt(a: MacroValue, b: MacroValue, t: number): MacroValue;
/**
 * The mapping between two captured looks: every key both hold whose value differs.  A key only
 * one look has is left out, because there's nothing to sweep it to.
 */
declare function captureMacro(a: Readonly<Record<string, MacroValue>>, b: Readonly<Record<string, MacroValue>>): MacroMapping;
/** Every mapped input's value at `t`. */
declare function macroAt(mapping: Readonly<MacroMapping>, t: number): Record<string, MacroValue>;
/**
 * The mapped keys whose live value is no longer what the macro at `t` would set, which is how a
 * slider knows its thumb has stopped describing the look.  A key missing from `current` isn't
 * counted.  `epsilon` should cover the rounding an input does to its own step, and can be given
 * per key.
 */
declare function macroDrift(mapping: Readonly<MacroMapping>, t: number, current: Readonly<Record<string, MacroValue>>, epsilon?: number | ((key: string) => number)): string[];
/** Whether a mapping has anything to sweep, so an empty macro can look empty. */
declare function macroIsSet(mapping: Readonly<MacroMapping>): boolean;
//#endregion
export { MacroMapping, MacroState, MacroValue, captureMacro, macroAt, macroBlends, macroDrift, macroIsSet, macroValueAt, macroValuesEqual };
//# sourceMappingURL=macro.d.ts.map