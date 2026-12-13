import { MacroMapping, MacroState, MacroValue } from "../inputs/macro.js";
import { Folder } from "../Folder.js";

//#region src/toolbar/FolderMacro.d.ts
interface FolderMacroConfig {
  /** A saved macro to start from. */
  state?: MacroState;
  /** Runs when the thumb moves or a look is captured. */
  onChange?: (state: MacroState, macro: FolderMacro) => void;
  /** How long a press on a set end is held before it captures again, in ms. @default 500 */
  holdMs?: number;
}
type End = 'a' | 'b';
type Look = Record<string, MacroValue>;
/**
 * One slider in a folder's header that sweeps the folder's inputs (its child folders' too)
 * between two captured looks.  Each end of the track is a cap: a press on an empty cap captures
 * the inputs as they stand; a press on a set cap jumps the thumb there; a held press or an
 * alt-click captures again.
 *
 * It sits in the header so a closed folder still shows it.  It isn't an {@link Input}: it has no
 * row, and its state is saved on the folder's preset, so loading a preset restores where the
 * thumb was and what it maps without writing any input.  The inputs stay the truth: move one by
 * hand and it keeps that value until the macro moves again, and the thumb goes hollow to say it
 * no longer describes the look.
 *
 * Moving the macro sets many inputs at once and records one undo step: a whole drag is one, and
 * so is a jump to a cap or a call to {@link set}.  Undo puts the thumb and every mapped input
 * back where they were before it, a hand-moved one included.  Code that calls `set` every frame
 * records a step every frame, as an input's own `set` does.
 */
declare class FolderMacro {
  #private;
  readonly folder: Folder;
  readonly element: HTMLElement;
  readonly elements: {
    a: HTMLElement;
    b: HTMLElement;
    track: HTMLElement;
    thumb: HTMLElement;
  };
  constructor(folder: Folder, config?: FolderMacroConfig);
  /** Where the thumb sits, `0..1`. */
  get t(): number;
  get mapping(): Readonly<MacroMapping>;
  /** Whether both looks are captured and differ, so there is something to sweep. */
  get isSet(): boolean;
  /** Which ends hold a captured look. */
  get captured(): {
    a: boolean;
    b: boolean;
  };
  /** The mapped inputs a hand has moved since the macro last set them. */
  get drift(): string[];
  /** Moves the thumb to `t` and sets every mapped input to its value there. */
  set(t: number): this;
  /** Captures the inputs as they stand as one end's look. */
  capture(end: End): this;
  /** Forgets both looks. */
  clear(): this;
  /** The folder's inputs as they stand, keyed by input id: the values a macro can carry. */
  look(): Look;
  save(): MacroState;
  /** Restores a saved macro.  Writes no input. */
  load(state: MacroState): this;
  /** Redraws the caps, the track and the thumb from the current state. */
  refresh(): this;
  dispose(): void;
  static style: string;
}
//#endregion
export { FolderMacro, FolderMacroConfig };
//# sourceMappingURL=FolderMacro.d.ts.map