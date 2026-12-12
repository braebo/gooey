import { describe, expect, test, afterEach } from 'vitest'

import { state } from './state'

const clamp = (v: number) => Math.min(4, Math.max(0, Math.round(v)))

describe('state transform', () => {
	const key = 'state-transform-test'

	afterEach(() => localStorage.removeItem(key))

	test('set, update, value =, and the stored value at creation', () => {
		localStorage.setItem(key, '9')
		const s = state(0, { key, transform: clamp })
		expect(s.value).toBe(4)

		s.set(-1)
		expect(s.value).toBe(0)

		s.update(() => 9)
		expect(s.value).toBe(4)

		// @ts-expect-error common direct assignment path
		s.value = 2.6
		expect(s.value).toBe(3)
	})

	test('fresh keyed state with transform does not write localStorage before subscribe', () => {
		const s = state(0, { key, transform: clamp })
		expect(localStorage.getItem(key)).toBeNull()
		const unsub = s.subscribe(() => {})
		unsub()
		expect(localStorage.getItem(key)).toBeNull()
	})

	test('stored out-of-range value reads clamped without rewriting storage', () => {
		localStorage.setItem(key, '9')
		const s = state(0, { key, transform: clamp })
		expect(s.value).toBe(4)
		expect(localStorage.getItem(key)).toBe('9')

		const seen: number[] = []
		const unsub = s.subscribe(v => seen.push(v))
		expect(seen).toEqual([4])
		expect(localStorage.getItem(key)).toBe('9')
		unsub()
	})

	test('storage event applies transform without persisting', () => {
		const s = state(0, { key, transform: clamp })
		const seen: number[] = []
		const unsub = s.subscribe(v => seen.push(v))
		seen.length = 0

		localStorage.setItem(key, '9')
		window.dispatchEvent(
			new StorageEvent('storage', { key, newValue: '9', storageArea: localStorage }),
		)

		expect(s.value).toBe(4)
		expect(localStorage.getItem(key)).toBe('9')
		unsub()
	})
})
