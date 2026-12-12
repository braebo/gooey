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
})