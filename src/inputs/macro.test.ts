import { describe, expect, test } from 'vitest'

import {
	captureMacro,
	macroAt,
	macroBlends,
	macroDrift,
	macroIsSet,
	macroValueAt,
	macroValuesEqual,
} from './macro'

describe('macroValueAt', () => {
	test('numbers interpolate, and t is clamped', () => {
		expect(macroValueAt(2, 6, 0)).toBe(2)
		expect(macroValueAt(2, 6, 0.25)).toBe(3)
		expect(macroValueAt(2, 6, 1)).toBe(6)
		expect(macroValueAt(2, 6, -3)).toBe(2)
		expect(macroValueAt(2, 6, 9)).toBe(6)
		expect(macroValueAt(2, 6, Number.NaN)).toBe(2)
	})

	test('number lists of one length interpolate per item', () => {
		expect(macroValueAt([0, 10], [1, 20], 0.5)).toEqual([0.5, 15])
	})

	test('number lists of different lengths switch at the halfway point', () => {
		expect(macroValueAt([0], [1, 2], 0.49)).toEqual([0])
		expect(macroValueAt([0], [1, 2], 0.5)).toEqual([1, 2])
	})

	test('a switch and a select hold a below halfway and b from it on', () => {
		expect(macroValueAt(false, true, 0.49)).toBe(false)
		expect(macroValueAt(false, true, 0.5)).toBe(true)
		expect(macroValueAt('nebula', 'off', 0.2)).toBe('nebula')
		expect(macroValueAt('nebula', 'off', 0.8)).toBe('off')
	})

	test('two # colours blend, and the ends are the captured strings untouched', () => {
		expect(macroValueAt('#000000', '#FFFFFF', 0)).toBe('#000000')
		expect(macroValueAt('#000000', '#FFFFFF', 1)).toBe('#FFFFFF')
		const mid = macroValueAt('#000000', '#ffffff', 0.5) as string
		expect(
			mid.toLowerCase().startsWith('#7f7f7f') || mid.toLowerCase().startsWith('#808080'),
		).toBe(true)
	})

	test('a word that happens to be hex digits is a word, not a colour', () => {
		expect(macroBlends('facade', 'decade')).toBe(false)
		expect(macroValueAt('facade', 'decade', 0.3)).toBe('facade')
	})

	test('a number against a non-number switches', () => {
		expect(macroBlends(1, '1')).toBe(false)
		expect(macroValueAt(1, 'one', 0.7)).toBe('one')
	})
})

describe('captureMacro', () => {
	test('keeps only the keys both looks hold and that differ', () => {
		const a = { gain: 1, hue: '#ff0000', on: true, same: 4, onlyA: 1 }
		const b = { gain: 3, hue: '#00ff00', on: false, same: 4, onlyB: 2 }
		expect(captureMacro(a, b)).toEqual({
			gain: [1, 3],
			hue: ['#ff0000', '#00ff00'],
			on: [true, false],
		})
	})

	test('two identical looks make an empty macro', () => {
		const look = { gain: 1, tint: [0, 0.5, 1] }
		const mapping = captureMacro(look, { gain: 1, tint: [0, 0.5, 1] })
		expect(mapping).toEqual({})
		expect(macroIsSet(mapping)).toBe(false)
	})

	test('colours that differ only in case are the same look', () => {
		expect(macroValuesEqual('#FFAA00', '#ffaa00')).toBe(true)
		expect(captureMacro({ c: '#FFAA00' }, { c: '#ffaa00' })).toEqual({})
	})
})

describe('macroAt', () => {
	const mapping = captureMacro(
		{ gain: 0, mode: 'a', v: [0, 0] },
		{ gain: 10, mode: 'b', v: [2, 4] },
	)

	test('sets every mapped key, and nothing else', () => {
		expect(macroAt(mapping, 0.25)).toEqual({ gain: 2.5, mode: 'a', v: [0.5, 1] })
	})

	test('0 is look a and 1 is look b', () => {
		expect(macroAt(mapping, 0)).toEqual({ gain: 0, mode: 'a', v: [0, 0] })
		expect(macroAt(mapping, 1)).toEqual({ gain: 10, mode: 'b', v: [2, 4] })
	})
})

describe('macroDrift', () => {
	const mapping = captureMacro({ gain: 0, mode: 'a' }, { gain: 10, mode: 'b' })

	test('none while the inputs sit where the macro put them', () => {
		expect(macroDrift(mapping, 0.3, macroAt(mapping, 0.3))).toEqual([])
	})

	test('names the mapped key a hand moved', () => {
		expect(macroDrift(mapping, 0.3, { gain: 7, mode: 'a' })).toEqual(['gain'])
	})

	test('ignores unmapped keys and keys the panel does not hold', () => {
		expect(macroDrift(mapping, 0.3, { gain: 3, other: 99 })).toEqual([])
	})

	test('epsilon covers an input rounding to its step', () => {
		expect(macroDrift(mapping, 0.3333, { gain: 3.33, mode: 'a' }, 0.01)).toEqual([])
		expect(macroDrift(mapping, 0.3333, { gain: 3.33, mode: 'a' })).toEqual(['gain'])
	})
})
