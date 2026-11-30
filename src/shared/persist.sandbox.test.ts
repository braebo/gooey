import { afterEach, describe, expect, it, vi } from 'vitest'
import { persist } from './persist'
import { localStorageStore } from './localStorageStore'
import { safeStorage } from './safeStorage'

// A sandboxed iframe (no allow-same-origin) throws on any `localStorage` access.
const sandbox = () =>
	vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
		throw new DOMException('denied', 'SecurityError')
	})

describe('storage that throws', () => {
	afterEach(() => vi.restoreAllMocks())

	it('persist keeps updating in memory across toggles', () => {
		sandbox()
		const p = persist<Record<string, boolean>>('sandbox-closed-map', {}, true)
		p.set({ a: true })
		p.set({ a: true, b: true })
		expect(p.get()).toEqual({ a: true, b: true })
	})

	it('localStorageStore still updates and notifies', () => {
		sandbox()
		const s = localStorageStore('sandbox-store', 1)
		const seen: number[] = []
		const un = s.subscribe(v => seen.push(v))
		s.set(2)
		s.set(3)
		un()
		expect(seen).toEqual([1, 2, 3])
	})

	it('safeStorage.getItem reports not ok instead of throwing', () => {
		sandbox()
		expect(safeStorage.getItem('x').ok).toBe(false)
	})
})
