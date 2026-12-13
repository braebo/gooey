import { Input, ValidInputValue } from "./inputs/Input.js";

//#region src/UndoManager.d.ts

/**
 * A recorded "action" callback that can be re-played forwards or backwards.
 */
type Commit<V extends ValidInputValue = ValidInputValue> = {
  from: V;
  to: V;
  target: Input<V>;
  setter?: (v: V) => void;
};
/**
 * A step that isn't one input's (a macro sweep): any two values, and the one function that puts
 * either back.
 */
type UndoStep<V = unknown> = {
  from: V;
  to: V;
  setter: (v: V) => void;
  target?: undefined;
};
declare class UndoManager {
  pointer: number;
  maxHistory: number;
  stack: Array<Commit | UndoStep>;
  /**
   * Ignores all commits while `true`.
   */
  lockedExternally: boolean;
  /**
   * `true` while an undo or redo replays a commit, so the replay isn't recorded as a change.
   */
  private _replaying;
  /**
   * How many {@link silently} calls are still holding commits off.
   */
  private _silent;
  constructor();
  /**
   * Runs `fn` with every commit dropped: the way to set many inputs at once (a preset load, a
   * macro sweep) without each write becoming its own undo step.  Commits stay dropped until the
   * microtask after `fn` returns or throws, so ones the inputs queue as they're set are dropped
   * too.  Calls can overlap; commits resume when the last one has let go.
   */
  silently<T>(fn: () => T): T;
  commit<V>(commit: Commit<V>, _debounce?: number): void;
  /**
   * Records a step even while {@link silently} holds commits off: for the caller that silenced
   * many writes and now records them as the one step they were.  A replay and the external lock
   * still drop it.
   */
  record<V>(commit: Commit<V> | UndoStep<V>): void;
  undo: () => void;
  redo: () => void;
  /**
   * Writes a commit's value back.  The lock spans the write alone, so a replay that commits
   * nothing (a color's setter writes its state directly) can't leave it set for the next real
   * change to be swallowed by.
   */
  private _replay;
  clear(): void;
}
//#endregion
export { Commit, UndoManager };
//# sourceMappingURL=UndoManager.d.ts.map