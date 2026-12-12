import type { Writable } from './store'

import { localStorageStore } from './localStorageStore'
import { get, writable } from './store'

export interface PrimitiveState<T> extends Writable<T> {
	readonly isState: true
	readonly value: T
	onChange: (cb: (v: T) => void) => void
	set(this: void, value: T): void
	refresh(): void
}

export interface ArrayState<T> extends PrimitiveState<T[]> {
	push: (item: T) => void
}

export interface MapState<K, V> extends PrimitiveState<Map<K, V>> {
	/**
	 * Set value and inform subscribers.
	 *
	 * Note: To update a map, use the `setKey` and `deleteKey` methods.
	 */
	set: (value: Map<K, V>) => void
	setKey: (key: K, value: V) => void
	deleteKey: (key: K) => void
}

export interface SetState<T> extends PrimitiveState<Set<T>> {
	add: (item: T) => void
	delete: (item: T) => void
}

export type UnionToIntersection<U> = (U extends any ? (x: U) => void : never) extends (
	x: infer I,
) => void
	? I
	: never

export type IsUnion<T> = [T] extends [UnionToIntersection<T>] ? false : true

export type UnionState<T> = { set: (value: T) => void } & Omit<PrimitiveState<T>, 'set'>

/**
 * A state store is a traditional observable store with additional methods for Arrays, Maps, Sets,
 * getting and setting the value, reacting to changes, and easily persisting to local storage.
 *
 * @param {(v: T) => void} set - Sets the value of the store.
 * @param {(v: T) => T} update - Provides the current value, and updates it to the returned value.
 * @param {(v: T) => void} subscribe - Subscribes to the store.
 * @param {() => T} get - Returns the current value of the store.
 * @param {() => void} refresh - Refreshes the store.
 * @param {(cb: (v: T) => void) => void} onChange - Adds a callback that runs when the store changes.
 * @param {() => void} destroy - Destroys the store and cleans up all listeners.
 * @param {boolean} isState - Whether this is a state store.
 * todo - A `subscribeOnce` or `subscribeFor` could be nice.
 */
export type State<T> =
	IsUnion<T> extends true
		? UnionState<T>
		: T extends Array<infer U>
			? ArrayState<U>
			: T extends Map<infer K, infer V>
				? MapState<K, V>
				: T extends Set<infer U>
					? SetState<U>
					: PrimitiveState<T>

// export type State<T> =
// 	[T] extends [Array<infer U>]
// 		? ArrayState<U>
// 		: [T] extends [Map<infer K, infer V>]
// 			? MapState<K, V>
// 			: [T] extends [Set<infer U>]
// 				? SetState<U>
// 				: IsUnion<T> extends true
// 					? UnionState<T>
// 					: PrimitiveState<T>

export interface StateOptions<T> extends Partial<Writable<T>> {
	/**
	 * If provided, the store will be persisted to local storage
	 * under the specified key.
	 * @default undefined
	 */
	key?: string
	/**
	 * If provided, localStorage updates will be debounced by
	 * the specified number of milliseconds. If both `debounce`
	 * and `throttle` are provided, `debounce` will take precedence.
	 */
	debounce?: number
	/**
	 * Optional callback function that runs after the store is
	 * updated and all subscribers have been notified.
	 */
	onChange?: (v: T) => void
	/**
	 * Runs on every write (`set`, `update`, `value =`) and on keyed reads from localStorage,
	 * so the store only ever holds what it returns: a clamp or a coercion.
	 */
	transform?: (v: T) => T
}

/**
 * An advanced store factory with additional features:
 *
 * - Support for Maps, Sets, and Arrays (enabling methods like `.push` and `.add`).
 * - A `.get` method for retrieving the current value of the store.
 * - Optional `onChange` callback for adding side effects without subscribing.
 * - Optional `key` argument for persisting the store to local storage.
 *
 * @param defaultValue - The default value of the store.
 * @param options - {@link StateOptions}
 *
 * @example
 * ```svelte
 * <script lang="ts">
 * 	import { state } from 'fractils'
 *
 * 	const foo = state([1, 2, 3], { key: 'foo' }) // persisted to local storage
 * 	foo.push(4)
 * 	foo.push('5') // Type error
 *
 * 	const bar = state(new Map<string, number>())
 * 	bar.setKey('count', 21) // `set` is taken, so we use `setKey` and `deleteKey`
 *
 * 	const baz = state(new Set<number>())
 * 	baz.add(5)
 * 	baz.push(6) // Type error
 * </script>
 *
 * <h1>{$foo} {$bar} {$baz}</h1>
 * ```
 */
export function state<T>(defaultValue: T, options?: StateOptions<T>): State<T> {
	const transform = options?.transform
	const initial = transform ? transform(defaultValue) : defaultValue

	const store = options?.key
		? localStorageStore(options.key, initial, {
				debounce: options?.debounce,
				onChange: options?.onChange,
				transform,
			})
		: writable(initial)

	function enhanceStore<S>(enhancer: (store: State<S>) => void) {
		if (enhancer) enhancer(store as unknown as State<S>)
	}

	if (Array.isArray(defaultValue)) {
		enhanceStore<T[]>(store => {
			store.push = (item: any) => {
				store.update(arr => [...arr, item])
			}
		})
	} else if (defaultValue instanceof Map) {
		enhanceStore<Map<any, any>>(store => {
			store.setKey = (key, value) => {
				store.update(map => {
					map.set(key, value)
					return map
				})
			}
			store.deleteKey = key => {
				store.update(map => {
					const newMap = new Map(map)
					newMap.delete(key)
					return newMap
				})
			}
		})
	}

	enhanceStore<Set<any>>(store => {
		if (defaultValue instanceof Set) {
			store.add = item => {
				store.update(set => new Set(set).add(item))
			}
			store.delete = item => {
				store.update(set => {
					const newSet = new Set(set)
					newSet.delete(item)
					return newSet
				})
			}
		}
	})

	if (transform && !options?.key) {
		const rawSet = store.set
		store.set = (v: T) => rawSet(transform(v))
		store.update = (fn: (v: T) => T) => store.set(fn(get(store)))
	}

	return {
		...store,
		isState: true as const,
		get value() {
			return get(store)
		},
		set value(v) {
			if (v === undefined) throw new Error('Cannot set state to undefined')
			store.set(v)
		},
		refresh() {
			store.set(get(store))
		},
	} as State<T>
}

export function isState<T>(v: any): v is State<T> {
	return typeof v === 'object' && v.isState === true
}

export function fromState<T>(state: T | State<T>) {
	return (isState(state) ? state.value : state) as T
}

// //- Test cases
// {
// 	const numArray = state([1, 2, 3])
// 	numArray.push(4)

// 	const myMap = state(new Map<string, number>())
// 	myMap.setKey('key1', 100)
// 	myMap.set(new Map())

// 	const mySet = state(new Set<number>())
// 	mySet.set(new Set())
// 	mySet.add(5)

// 	const myString = state('hello')
// 	myString.set('world')

// 	type MyType = 'foo' | 'bar'
// 	const myType = state<MyType>('foo')
// 	myType.set('bar')

// 	type Foo = { foo: string }
// 	const myObject = state<Foo>({ foo: 'bar' })
// 	myObject.set({ foo: 'baz' })
// }
