---
"gooey": minor
---

An opaque panel: `gooey.performance = { opaque: true }` (and `performance.opaque` in the options) makes the panel and its select menus solid, so nothing of the page shows through them and nothing is blurred behind them, whatever `blur` says. Settings → UI gets an "opaque" switch, and it persists under `storage.performance` beside `shadows` and `blur`. It's off by default, and off is the look as it was.

How: the default theme's see-through backgrounds each mix a colour with `transparent` at `--gooey-opacity`, so opaque sets that one variable to 1 on the wrapper; the colours move only by the 5% that used to show through. A theme that writes an alpha of its own still gets a solid panel and menu, because each also gets a solid colour under its background, and those layers then blend with the panel. Three edges: a theme whose `folder_background` is an image or gradient loses it while opaque is on, a disabled root folder still dims to 80%, and the theme editor's `opacity` value changes nothing until opaque is off again.

What changes for existing code: `gooey.performance` now reads `{ shadows, blur, opaque }`, and the wrapper carries a `data-opaque` attribute (`on` or `off`).
