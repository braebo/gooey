import type { ModelContext, WebMCPTool } from './modelContext'

import { describe, expect, test } from 'vitest'

import { registerTools, resolveModelContext } from './modelContext'

/**
 * A stand-in for `document.modelContext`, which only exists in Chrome's WebMCP origin trial.
 */
class MockModelContext implements ModelContext {
	tools = new Map<string, WebMCPTool>()
	signals: AbortSignal[] = []
	unregistered: string[] = []

	registerTool(tool: WebMCPTool, options?: { signal?: AbortSignal }): void {
		this.tools.set(tool.name, tool)
		if (options?.signal) this.signals.push(options.signal)
	}

	unregisterTool(name: string): void {
		this.tools.delete(name)
		this.unregistered.push(name)
	}

	get names(): string[] {
		return [...this.tools.keys()]
	}
}

const tool = (name: string): WebMCPTool => ({
	name,
	description: `the ${name} tool`,
	inputSchema: { type: 'object', properties: {} },
	execute: () => `${name} ran`,
})

describe('resolveModelContext', () => {
	test('reads document.modelContext by default', () => {
		const mc = new MockModelContext()
		Object.defineProperty(document, 'modelContext', { value: mc, configurable: true })

		try {
			expect(resolveModelContext()).toBe(mc)
		} finally {
			// @ts-expect-error - not a real Document member
			delete document.modelContext
		}
	})

	test('takes the first host that can register, in the order given', () => {
		const docCtx = { registerTool() {} }
		const navCtx = { registerTool() {} }

		expect(resolveModelContext([{ modelContext: docCtx }, { modelContext: navCtx }])).toBe(docCtx)
		// Older Chrome: document has none, navigator does.
		expect(resolveModelContext([{}, { modelContext: navCtx }])).toBe(navCtx)
	})

	test('absence is undefined, never a throw', () => {
		expect(resolveModelContext([])).toBeUndefined()
		expect(resolveModelContext([null, undefined, {}, { modelContext: {} }])).toBeUndefined()
	})

	test('accepts only a context whose registerTool is a function', () => {
		expect(resolveModelContext([{ modelContext: { registerTool: 'nope' } }])).toBeUndefined()
	})
})

describe('registerTools', () => {
	test('registers every tool against one shared signal', () => {
		const mc = new MockModelContext()
		const tools = [tool('a'), tool('b'), tool('c')]

		registerTools(mc, tools)

		expect(mc.names).toEqual(['a', 'b', 'c'])
		expect(mc.signals).toHaveLength(3)
		expect(new Set(mc.signals).size).toBe(1)
		expect(tools.every(t => t === mc.tools.get(t.name))).toBe(true)
	})

	test('dispose aborts the signal and unregisters every name', () => {
		const mc = new MockModelContext()

		const dispose = registerTools(mc, [tool('a'), tool('b')])
		dispose()

		expect(mc.signals.every(signal => signal.aborted)).toBe(true)
		expect(mc.names).toEqual([])
		expect(mc.unregistered).toEqual(['a', 'b'])
	})

	test('dispose survives a context without unregisterTool', () => {
		const mc = new MockModelContext()
		delete (mc as { unregisterTool?: unknown }).unregisterTool

		expect(() => registerTools(mc, [tool('a')])()).not.toThrow()
		expect(mc.signals.every(signal => signal.aborted)).toBe(true)
	})

	test('a throwing registerTool takes nothing down with it', () => {
		const mc = new MockModelContext()
		let calls = 0
		mc.registerTool = (tool, options) => {
			calls++
			if (tool.name === 'b') throw new Error('no')
			mc.tools.set(tool.name, tool)
			if (options?.signal) mc.signals.push(options.signal)
		}

		expect(() => registerTools(mc, [tool('a'), tool('b'), tool('c')])).not.toThrow()
		expect(calls).toBe(3)
		expect(mc.names).toEqual(['a', 'c'])
	})
})
