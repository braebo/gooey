import type { Input, ValidInputValue } from './inputs/Input'

/**
 * A recorded "action" callback that can be re-played forwards or backwards.
 */
export type Commit<V extends ValidInputValue = ValidInputValue> = {
	from: V
	to: V
	target: Input<V>
	setter?: (v: V) => void
}

/**
 * A step that isn't one input's (a macro sweep): any two values, and the one function that puts
 * either back.
 */
export type UndoStep<V = unknown> = {
	from: V
	to: V
	setter: (v: V) => void
	target?: undefined
}

export class UndoManager {
	pointer = -1
	maxHistory = 50
	stack: Array<Commit | UndoStep> = []

	/**
	 * Ignores all commits while `true`.
	 */
	lockedExternally = false

	/**
	 * `true` while an undo or redo replays a commit, so the replay isn't recorded as a change.
	 */
	private _replaying = false

	/**
	 * How many {@link silently} calls are still holding commits off.
	 */
	private _silent = 0

	constructor() {}

	/**
	 * Runs `fn` with every commit dropped: the way to set many inputs at once (a preset load, a
	 * macro sweep) without each write becoming its own undo step.  Commits stay dropped until the
	 * microtask after `fn` returns or throws, so ones the inputs queue as they're set are dropped
	 * too.  Calls can overlap; commits resume when the last one has let go.
	 */
	silently<T>(fn: () => T): T {
		this._silent++
		try {
			return fn()
		} finally {
			Promise.resolve().then(() => {
				this._silent--
			})
		}
	}

	commit<V>(commit: Commit<V>, _debounce = 100) {
		if (this._silent > 0) return
		this.record(commit)
	}

	/**
	 * Records a step even while {@link silently} holds commits off: for the caller that silenced
	 * many writes and now records them as the one step they were.  A replay and the external lock
	 * still drop it.
	 */
	record<V>(commit: Commit<V> | UndoStep<V>) {
		if (this._replaying || this.lockedExternally) {
			return
		}

		const diff = this.pointer + 1 - this.stack.length

		if (diff < 0) {
			this.stack = this.stack.slice(0, diff)
		}

		this.pointer++
		this.stack.push(commit as Commit | UndoStep)

		if (this.stack.length > this.maxHistory) {
			this.stack.shift()
			this.pointer--
		}
	}

	undo = () => {
		if (this.pointer === -1) {
			return
		}

		const commit = this.stack[this.pointer]
		this._replay(commit, commit.from)
		this.pointer--
	}

	redo = () => {
		if (this.pointer + 1 > this.stack.length - 1) {
			return
		}

		const commit = this.stack[this.pointer + 1]
		this._replay(commit, commit.to)
		this.pointer++
	}

	/**
	 * Writes a commit's value back.  The lock spans the write alone, so a replay that commits
	 * nothing (a color's setter writes its state directly) can't leave it set for the next real
	 * change to be swallowed by.
	 */
	private _replay(commit: Commit | UndoStep, value: unknown) {
		this._replaying = true
		try {
			if (commit.setter) {
				;(commit.setter as (v: unknown) => void)(value)
			} else {
				// No setter, so it's an input's commit, and it has a target.
				;(commit as Commit).target.set(value as ValidInputValue)
			}
		} finally {
			this._replaying = false
		}
	}

	clear() {
		this.stack = []
		this.pointer = -1
	}
}
