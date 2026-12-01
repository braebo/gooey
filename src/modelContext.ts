//· WebMCP types ······································································¬

/**
 * The subset of a WebMCP tool declaration that gooey produces.
 *
 * WebMCP is a
 * {@link https://webmachinelearning.github.io/webmcp/|W3C Community Group draft} and ships behind
 * a Chrome origin trial, so the DOM lib has no types for it yet.  These declarations are
 * deliberately minimal -- just enough to call `registerTool` -- and are not a global augmentation,
 * so they can't conflict with the real thing once browsers ship it.
 */
export interface WebMCPTool {
	/** A unique, stable identifier the agent calls. */
	name: string
	/** A one-line, human-readable explanation of what calling the tool does. */
	description: string
	/** A JSON Schema describing the tool's argument object. */
	inputSchema: WebMCPInputSchema
	/** Runs the tool and returns a string result for the agent. */
	execute: (args: Record<string, unknown>) => string | Promise<string>
}

/**
 * A JSON Schema object describing a {@link WebMCPTool}'s arguments.
 */
export interface WebMCPInputSchema {
	type: 'object'
	properties: Record<string, Record<string, unknown>>
	required?: string[]
	additionalProperties?: boolean
}

/**
 * The `modelContext` surface gooey uses.  The real object has more on it (`getTools`,
 * `executeTool`), but registration is the only half a page needs.
 */
export interface ModelContext {
	registerTool(tool: WebMCPTool, options?: { signal?: AbortSignal }): unknown
	unregisterTool?(name: string): unknown
}
//⌟

//· Host lookup ·······································································¬

/**
 * Reads `modelContext` off the first host that can actually register, returning `undefined` when
 * none does.  The default is `document` only -- the 2026-05-27 draft moved the API off
 * `navigator`, so a `navigator.modelContext` fallback would only find deprecated implementations;
 * a caller on an older Chrome passes `[document, navigator]`.
 */
export function resolveModelContext(
	hosts: readonly unknown[] = [globalThis.document],
): ModelContext | undefined {
	for (const host of hosts) {
		const mc = (host as { modelContext?: ModelContext } | null | undefined)?.modelContext
		if (mc && typeof mc.registerTool === 'function') return mc
	}
	return undefined
}
//⌟

//· Registration ······································································¬

/**
 * Registers every tool and returns the dispose: it aborts the signal handed to `registerTool` and
 * calls `unregisterTool` where the implementation has one, swallowing whatever either throws (the
 * draft doesn't pin down how a page revokes a tool).
 */
export function registerTools(ctx: ModelContext, tools: readonly WebMCPTool[]): () => void {
	const controller = new AbortController()
	const names: string[] = []

	for (const tool of tools) {
		names.push(tool.name)
		try {
			// If `signal` isn't a member of the draft's options bag, WebIDL drops it and dispose's
			// unregisterTool covers the revocation instead.
			ctx.registerTool(tool, { signal: controller.signal })
		} catch {
			// A host that rejects a registration must not take the page down with it.
		}
	}

	return () => {
		controller.abort()
		if (typeof ctx.unregisterTool !== 'function') return
		for (const name of names) {
			try {
				ctx.unregisterTool(name)
			} catch {
				// Already gone — that's what dispose was for.
			}
		}
	}
}
//⌟
