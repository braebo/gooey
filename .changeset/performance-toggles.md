---
"gooey": minor
---

Performance toggles: `gooey.performance = { shadows: 0-4, blur }` (and `performance` in the options) caps how many layers each multi-layer `box-shadow` in the panel and its select menus keeps, and turns the frosted-glass backdrop blur off. Settings → UI gets a "shadows" slider and a "blur" switch. Both persist under `storage.performance` (on by default), whatever `storage.theme` says. At `shadows: 0` every `box-shadow` and `text-shadow` in the panel and its select menus is off, except a gradient stop's ring, which is how you tell the selected stop. Tooltips mount outside the panel and keep their shadow at every level.

What changes for existing code:

- The default theme no longer sets `--gooey-controller_box-shadow` or `--gooey-input-number-range_box-shadow`. Each is now numbered layers (`--gooey-controller_box-shadow-1`, `-2`; the range's `-1` to `-4`), so a level can drop them one at a time. Setting the old whole-shadow var in a theme still works and replaces the stack, but then only level 0 touches it, and since no built-in theme overwrites it anymore, it stays on the panel after a switch to a theme that doesn't set it, until reload.
- No input in the settings folder records an undo step: undo is for the person's values. The new folder option `undoable: false` is how; any folder can use it.
- A child gooey (`parentGooey`) shares its parent's themer, so its `performance` reads and writes the parent's.
- `Folder.save` skips a folder by `saveable: false` alone. A folder of yours that happens to share the settings folder's title is now saved.
