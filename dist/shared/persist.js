//#region src/shared/persist.ts
/**
* Persists a value in localStorage.
* @returns An object with a `get` and `set` method that syncs with localStorage.
*
* @example
* ```ts
* // Let's say 'foo' is already "42" in localStorage:
*
* const foo = persist('foo', 5) // initial value won't be used
*
* foo.value // 42
* // or
* foo.get() // 42
*
* foo.value = 123
* // or
* foo.set(123)
*
* localStorage.getItem('foo') // "123"
* ```
*/
function persist(key, initialValue = void 0, quiet = false) {
	let warned = false;
	const warn = () => {
		if (!quiet && !warned) console.warn(`localStorage is not available for key "${key}"`);
		warned = true;
	};
	let value = initialValue;
	return {
		get() {
			try {
				const storedValue = localStorage.getItem(key);
				return storedValue ? JSON.parse(storedValue) : value;
			} catch {
				warn();
				return value;
			}
		},
		set(newValue) {
			value = newValue;
			try {
				localStorage.setItem(key, JSON.stringify(newValue));
			} catch {
				warn();
			}
		},
		update(cb) {
			this.set(cb(this.get()));
		},
		get value() {
			return this.get();
		},
		set value(v) {
			this.set(v);
		}
	};
}

//#endregion
export { persist };
//# sourceMappingURL=persist.js.map