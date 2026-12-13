import { afterEach, describe, expect, test } from 'vitest'
import { GooeyTest } from './tests/Gooey/GooeyTest'
import type { Gooey } from './Gooey'

const G = new GooeyTest()

const gooeys: Gooey[] = []
function addGooey(title: string) {
	const gooey = G.addGooey({ title })
	gooeys.push(gooey)
	return gooey
}

afterEach(() => {
	for (const gooey of gooeys.splice(0)) gooey.dispose()
})

describe('UndoManager', () => {
	test('change two inputs, undo once, change one: the history follows', () => {
		const gooey = addGooey('undo-two-numbers')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)
		const b = gooey.addNumber('b', 0)

		a.set(1)
		b.set(2)
		um.undo()
		expect(b.value).toBe(0)

		a.set(3)
		expect(um.stack.map(c => c.to)).toEqual([1, 3])

		um.undo()
		expect(a.value).toBe(1)
		um.undo()
		expect(a.value).toBe(0)
		expect(b.value).toBe(0)
	})

	test('an undo whose replay commits nothing leaves the next change on the record', () => {
		const gooey = addGooey('undo-color-then-number')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)
		const c = gooey.addColor('c', '#000000')

		a.set(1)
		c.set('#ff0000')
		// A color's undo replays through its setter, which writes the state without a commit.
		um.undo()
		expect(c.value.hex).toBe('#000000ff')

		a.set(2)
		expect(um.stack.map(commit => commit.to)).toEqual([1, 2])

		um.undo()
		expect(a.value).toBe(1)
		um.undo()
		expect(a.value).toBe(0)
	})

	test('a redo whose replay commits nothing leaves the next change on the record', () => {
		const gooey = addGooey('redo-color-then-number')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)
		const c = gooey.addColor('c', '#000000')

		c.set('#ff0000')
		um.undo()
		um.redo()
		expect(c.value.hex).toBe('#ff0000ff')

		a.set(1)
		um.undo()
		expect(a.value).toBe(0)
		expect(c.value.hex).toBe('#ff0000ff')
	})

	test('an undo replay is never recorded as a change of its own', () => {
		const gooey = addGooey('undo-replay-not-recorded')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)

		a.set(1)
		a.set(2)
		um.undo()
		um.undo()
		expect(um.stack).toHaveLength(2)
		expect(um.pointer).toBe(-1)

		um.redo()
		um.redo()
		expect(a.value).toBe(2)
		expect(um.stack).toHaveLength(2)
		expect(um.pointer).toBe(1)
	})

	test('silently drops the commits of its writes, and the next change records again', async () => {
		const gooey = addGooey('undo-silently')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)

		um.silently(() => a.set(5))
		expect(a.value).toBe(5)
		expect(um.stack).toHaveLength(0)

		await Promise.resolve()
		a.set(6)
		expect(um.stack).toHaveLength(1)
	})

	test('overlapping silently calls hold commits off until the last lets go', async () => {
		const gooey = addGooey('undo-silently-overlap')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)

		um.silently(() => {
			um.silently(() => a.set(1))
			// The inner call returning must not let this write through.
			a.set(2)
		})
		expect(um.stack).toHaveLength(0)

		await Promise.resolve()
		a.set(3)
		expect(um.stack).toHaveLength(1)
	})

	test('silently lets go even when its callback throws', async () => {
		const gooey = addGooey('undo-silently-throws')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)

		expect(() =>
			um.silently(() => {
				throw new Error('boom')
			}),
		).toThrow('boom')

		await Promise.resolve()
		a.set(1)
		expect(um.stack).toHaveLength(1)
	})

	test('record gets one step through silently, and a step with no target replays by its setter', () => {
		const gooey = addGooey('undo-record')
		const um = gooey._undoManager
		const a = gooey.addNumber('a', 0)
		const b = gooey.addNumber('b', 0)

		const both = (v: number) =>
			um.silently(() => {
				a.set(v)
				b.set(v)
			})
		both(4)
		// Still silent here: `commit` would drop it.
		um.record({ from: 0, to: 4, setter: both })
		expect(um.stack).toHaveLength(1)

		um.undo()
		expect([a.value, b.value]).toEqual([0, 0])
		um.redo()
		expect([a.value, b.value]).toEqual([4, 4])
		// Neither replay recorded itself.
		expect(um.stack).toHaveLength(1)
	})

	test('record is dropped while a step replays', () => {
		const gooey = addGooey('undo-record-replaying')
		const um = gooey._undoManager
		// A setter that records, with no silence around it: only the replay guard can stop it.
		const again = () => um.record({ from: 0, to: 1, setter: () => {} })
		um.record({ from: 0, to: 1, setter: again })
		um.undo()
		um.redo()
		expect(um.stack).toHaveLength(1)
	})

	test('record is dropped under the external lock', () => {
		const gooey = addGooey('undo-record-locked')
		const um = gooey._undoManager
		um.lockedExternally = true
		um.record({ from: 0, to: 1, setter: () => {} })
		expect(um.stack).toHaveLength(0)
	})
})
