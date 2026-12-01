---
"gooey": minor
---

A new `gooey/model-context` subpath holds the WebMCP plumbing on its own, dependency free: the
`ModelContext`/`WebMCPTool`/`WebMCPInputSchema` types (re-exported from `gooey` as before) plus
`resolveModelContext(hosts)` — which reads `modelContext` off the first host that can register,
`document` by default — and `registerTools(ctx, tools)`, which registers every tool against one
abort signal and returns a dispose. Mission Control's `/threads` page now imports it instead of
carrying its own copy.
