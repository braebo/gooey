//#region src/modelContext.ts
/**
* Reads `modelContext` off the first host that can actually register, returning `undefined` when
* none does.  The default is `document` only -- the 2026-05-27 draft moved the API off
* `navigator`, so a `navigator.modelContext` fallback would only find deprecated implementations;
* a caller on an older Chrome passes `[document, navigator]`.
*/
function resolveModelContext(hosts = [globalThis.document]) {
	for (const host of hosts) {
		const mc = host?.modelContext;
		if (mc && typeof mc.registerTool === "function") return mc;
	}
}
/**
* Registers every tool and returns the dispose: it aborts the signal handed to `registerTool` and
* calls `unregisterTool` where the implementation has one, swallowing whatever either throws (the
* draft doesn't pin down how a page revokes a tool).
*/
function registerTools(ctx, tools) {
	const controller = new AbortController();
	const names = [];
	for (const tool of tools) {
		names.push(tool.name);
		try {
			ctx.registerTool(tool, { signal: controller.signal });
		} catch {}
	}
	return () => {
		controller.abort();
		if (typeof ctx.unregisterTool !== "function") return;
		for (const name of names) try {
			ctx.unregisterTool(name);
		} catch {}
	};
}

//#endregion
export { registerTools, resolveModelContext };
//# sourceMappingURL=model-context.js.map