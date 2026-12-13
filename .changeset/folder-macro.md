---
"gooey": minor
---

Folder macros: `folder.addMacro()` puts one slider in the folder's header that sweeps its inputs, and its child folders', between two captured looks. Set the dials to a look and click the track's left cap, set them to another and click the right cap (a click on a set cap jumps there; a held press or alt-click captures it again); the slider then blends every input that differs (numbers and same-length number lists interpolate, two hex colours blend, anything else switches at the halfway point). A raw dial touched afterwards keeps its value, and the thumb goes hollow to say the look has drifted. The macro's position and looks are saved on the folder's preset (`FolderPreset.macro`); a sweep is one undo step (a whole drag, a jump to a cap, or a `set(t)` call), and undoing it puts the thumb and every mapped input back. `FolderMacro`, `MacroState`, `MacroMapping` and the pure helpers (`captureMacro`, `macroAt`, `macroDrift`, …) are exported.

Also fixed: a drag that began on one folder's toolbar button and ended outside that folder left its header's toggle armed, so the header's next click did nothing.
