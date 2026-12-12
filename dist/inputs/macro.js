import { sampleGradient } from "./InputGradient.js";

//#region src/inputs/macro.ts
const clamp01 = (t) => Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
const isNumberList = (v) => Array.isArray(v) && v.every((n) => typeof n === "number");
/** A colour a macro blends.  The `#` is required, so a select option like `facade` stays a word. */
const isHex = (v) => typeof v === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v);
/** Whether two values are the same look, numbers within `epsilon`. */
function macroValuesEqual(x, y, epsilon = 1e-9) {
	if (typeof x === "number" && typeof y === "number") return Math.abs(x - y) <= epsilon;
	if (isNumberList(x) && isNumberList(y)) return x.length === y.length && x.every((n, i) => Math.abs(n - y[i]) <= epsilon);
	if (isHex(x) && isHex(y)) return x.toLowerCase() === y.toLowerCase();
	return x === y;
}
/**
* Whether a pair can blend, or can only switch.  Numbers blend, lists of numbers of one length
* blend, and two `#` colours blend; everything else switches.
*/
function macroBlends(a, b) {
	if (typeof a === "number" && typeof b === "number") return true;
	if (isNumberList(a) && isNumberList(b)) return a.length === b.length;
	return isHex(a) && isHex(b);
}
/**
* One input's value at `t` (clamped to `0..1`).  A pair that blends is interpolated, colours the
* way a gradient input blends its stops; a pair that can't (a switch, a select) holds `a` below
* the halfway point and `b` from it on.
*/
function macroValueAt(a, b, t) {
	t = clamp01(t);
	if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
	if (isNumberList(a) && isNumberList(b) && a.length === b.length) return a.map((n, i) => n + (b[i] - n) * t);
	if (isHex(a) && isHex(b)) {
		if (t === 0) return a;
		if (t === 1) return b;
		return sampleGradient([{
			offset: 0,
			color: a
		}, {
			offset: 1,
			color: b
		}], t);
	}
	return t < .5 ? a : b;
}
/**
* The mapping between two captured looks: every key both hold whose value differs.  A key only
* one look has is left out, because there's nothing to sweep it to.
*/
function captureMacro(a, b) {
	const mapping = {};
	for (const key of Object.keys(a)) {
		if (!(key in b)) continue;
		if (macroValuesEqual(a[key], b[key])) continue;
		mapping[key] = [a[key], b[key]];
	}
	return mapping;
}
/** Every mapped input's value at `t`. */
function macroAt(mapping, t) {
	const out = {};
	for (const key of Object.keys(mapping)) {
		const [a, b] = mapping[key];
		out[key] = macroValueAt(a, b, t);
	}
	return out;
}
/**
* The mapped keys whose live value is no longer what the macro at `t` would set, which is how a
* slider knows its thumb has stopped describing the look.  A key missing from `current` isn't
* counted.  `epsilon` should cover the rounding an input does to its own step, and can be given
* per key.
*/
function macroDrift(mapping, t, current, epsilon = 1e-6) {
	const want = macroAt(mapping, t);
	const eps = typeof epsilon === "function" ? epsilon : () => epsilon;
	return Object.keys(want).filter((key) => key in current && !macroValuesEqual(want[key], current[key], eps(key)));
}
/** Whether a mapping has anything to sweep, so an empty macro can look empty. */
function macroIsSet(mapping) {
	return Object.keys(mapping).length > 0;
}

//#endregion
export { captureMacro, macroAt, macroBlends, macroDrift, macroIsSet, macroValueAt, macroValuesEqual };
//# sourceMappingURL=macro.js.map