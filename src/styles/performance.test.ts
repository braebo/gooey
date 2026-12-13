import { describe, expect, test, beforeEach } from 'vitest'
import type { GooeyShadowLayers } from '../Gooey'
import { GooeyTest } from '../tests/Gooey/GooeyTest'
import { Themer } from './themer/Themer'

// Both under one prefix, so `beforeEach` clears every key a test here can write.
const THEMER_PERF_KEY = 'perf::themer-shadows'
const GOOEY_PERF_KEY = 'perf::gooey'

beforeEach(() => {
	for (const k of Object.keys(localStorage)) {
		if (k.startsWith('perf::')) localStorage.removeItem(k)
	}
})

const G = new GooeyTest()

/** Computed on `origin/main` gooey CSS before performance toggles (Playwright / Vitest browser). */
const DARK_RANGE_BOX_SHADOW_MAIN =
	'rgba(0, 0, 0, 0.2) -2px 2px 2.5px 0px, rgba(0, 0, 0, 0.2) 2px 2px 5px 0px, rgba(0, 0, 0, 0.2) 2px 3px 10px 0px, rgba(0, 0, 0, 0.2) 2px 4px 4px 0px'

const isDeadShadowLayer = (part: string) => {
	const t = part.trim()
	return (
		/^0px 0px 0px 0px transparent$/i.test(t) ||
		/^rgba\(0,\s*0,\s*0,\s*0\)\s+0px\s+0px\s+0px\s+0px$/i.test(t)
	)
}

const countShadowLayers = (boxShadow: string) => {
	if (boxShadow === 'none') return 0
	return boxShadow
		.split(/,(?![^(]*\))/)
		.map(part => part.trim())
		.filter(part => part && !isDeadShadowLayer(part)).length
}

const finishAnimations = (el: Element) => {
	el.getAnimations({ subtree: true }).forEach(a => a.finish())
}

const rangeShadow = (gooey: ReturnType<GooeyTest['addGooey']>) => {
	const range = gooey.element.querySelector('input.gooey-input-number-range')!
	return getComputedStyle(range).boxShadow
}

const rootContent = (gooey: ReturnType<GooeyTest['addGooey']>) =>
	gooey.element.querySelector(':scope > .gooey-content-wrapper > .gooey-content')!

describe('performance toggles', () => {
	test('default dark range box-shadow matches pre-change main', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		gooey.addNumber('n', 0.5, { min: 0, max: 1 })
		expect(rangeShadow(gooey)).toBe(DARK_RANGE_BOX_SHADOW_MAIN)
		expect(countShadowLayers(DARK_RANGE_BOX_SHADOW_MAIN)).toBe(4)
		gooey.dispose()
	})

	test('performance.shadows 2 keeps two layers on the range', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		gooey.addNumber('n', 0.5, { min: 0, max: 1 })
		gooey.performance = { shadows: 2 }
		finishAnimations(gooey.element.querySelector('input.gooey-input-number-range')!)
		expect(countShadowLayers(rangeShadow(gooey))).toBe(2)
		gooey.dispose()
	})

	test('performance.shadows 0 removes box-shadow on the range and a folder header', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		gooey.addNumber('n', 0.5, { min: 0, max: 1 })
		const folder = gooey.addFolder('nested')
		gooey.performance = { shadows: 0 }

		const range = gooey.element.querySelector('input.gooey-input-number-range')!
		const header = folder.element.querySelector('.gooey-header')!
		finishAnimations(range)
		finishAnimations(header)
		expect(getComputedStyle(range).boxShadow).toBe('none')
		expect(getComputedStyle(header).boxShadow).toBe('none')
		gooey.dispose()
	})

	test('performance.shadows 0 leaves no box-shadow on any element or pseudo-element of a whole panel', () => {
		const gooey = G.addGooey({
			themeMode: 'dark',
			height: 40,
			settingsFolder: { closed: false },
		})
		gooey.addNumber('n', 0.5, { min: 0, max: 1 })
		gooey.addSwitch('on', true)
		gooey.addSwitch('off', false)
		gooey.addText('t', 'text')
		gooey.addColor('c', '#ff0000')
		gooey.addButton('b', () => {})
		gooey.addGradient('g', ['#3b82f6', '#eab308', '#ef4444'])
		const select = gooey.addSelect('pick', { value: 'a', options: ['a', 'b'] })
		gooey.addFolder('nested').addNumber('m', 1, { min: 0, max: 2 })
		select.selectController.open()

		// gooey's own css paints no shadow on a pseudo-element today, so one is planted on each
		// kind: the floor's `*::before` / `*::after` are for the rule somebody adds next.
		const planted = document.createElement('style')
		planted.textContent = `
			.gooey-root .gooey-header::before { content: ''; box-shadow: 0 0 2px red; }
			.gooey-root .gooey-header::after { content: ''; box-shadow: 0 0 2px red; }
		`
		document.head.append(planted)

		const wrapper = gooey.element.closest('.gooey-wrapper')!
		const dropdown = select.elements.controllers.select.dropdown
		const painted = () => {
			finishAnimations(wrapper)
			finishAnimations(dropdown)
			const hits: string[] = []
			const els = new Set<Element>([
				...Array.from(wrapper.querySelectorAll('.gooey-root, .gooey-root *')),
				dropdown,
				...Array.from(dropdown.querySelectorAll('*')),
			])
			for (const el of els) {
				const isStop = el.classList.contains('gooey-input-gradient-stop')
				// Not scanned: the slider thumb.  `getComputedStyle(el, '::-webkit-slider-thumb')`
				// answers with the input's own style, so the thumb's floor rule has no test.
				for (const pseudo of [undefined, '::before', '::after']) {
					// The one exemption: a gradient stop's own ring is selection state, pinned below.
					if (isStop && !pseudo) continue
					const shadow = getComputedStyle(el, pseudo).boxShadow
					if (shadow !== 'none') hits.push(`${el.className}${pseudo ?? ''}: ${shadow}`)
				}
			}
			return hits
		}

		// The scan has to be able to see each kind, or an empty result at 0 says nothing.
		const before = painted()
		expect(before.some(hit => !/::[\w-]+: /.test(hit))).toBe(true)
		expect(before.some(hit => /::before: /.test(hit))).toBe(true)
		expect(before.some(hit => /::after: /.test(hit))).toBe(true)

		gooey.performance = { shadows: 0 }
		expect(painted()).toEqual([])

		planted.remove()
		select.selectController.close()
		gooey.dispose()
	})

	// A thumb's computed style can't be read from script (see the scan above), so this pins that
	// the floor's rule for it is in the sheet, not what the thumb computes.
	test('the level-0 floor carries a rule for the slider thumb', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		const sheets = [...Array.from(document.styleSheets), ...document.adoptedStyleSheets]
		const rules = sheets.flatMap(sheet => Array.from(sheet.cssRules))
		const thumb = rules.find(
			(r): r is CSSStyleRule =>
				r instanceof CSSStyleRule &&
				/data-shadows=.0./.test(r.selectorText) &&
				r.selectorText.includes('::-webkit-slider-thumb'),
		)
		expect(thumb).toBeDefined()
		expect(thumb!.style.getPropertyValue('box-shadow')).toBe('none')
		expect(thumb!.style.getPropertyPriority('box-shadow')).toBe('important')
		gooey.dispose()
	})

	test('the switch track pseudo-element paints no shadow by default, as on main', () => {
		for (const themeMode of ['dark', 'light'] as const) {
			const gooey = G.addGooey({ themeMode })
			gooey.addSwitch('s', false)
			const sw = gooey.element.querySelector('.gooey-controller-switch')!
			finishAnimations(sw)
			expect(getComputedStyle(sw, '::after').boxShadow).toBe('none')
			gooey.dispose()
		}
	})

	test('a selected gradient stop still shows its ring at performance.shadows 0', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		const gradient = gooey.addGradient('g', ['#3b82f6', '#eab308', '#ef4444'])
		gradient.select(1)
		gooey.performance = { shadows: 0 }

		const stops = Array.from(
			gooey.element.querySelectorAll<HTMLElement>('.gooey-input-gradient-stop'),
		)
		const selected = stops.find(s => s.classList.contains('selected'))!
		const other = stops.find(s => !s.classList.contains('selected'))!
		expect(selected).toBeDefined()
		finishAnimations(gooey.element)

		const ring = (el: Element) => getComputedStyle(el).boxShadow
		expect(ring(other)).toMatch(/0px 0px 0px 1px$/)
		expect(ring(selected)).toMatch(/0px 0px 0px 1\.5px$/)
		expect(ring(selected).replace(/ 0px.*/, '')).not.toBe(ring(other).replace(/ 0px.*/, ''))

		// Nothing else in the row keeps one.
		const row = selected.closest('.gooey-input-container')!
		row.querySelectorAll('*:not(.gooey-input-gradient-stop)').forEach(el => {
			expect(getComputedStyle(el).boxShadow).toBe('none')
		})
		gooey.dispose()
	})

	test('blur off clears backdrop-filter on root content', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		gooey.performance = { blur: false }
		expect(getComputedStyle(rootContent(gooey)).backdropFilter).toBe('none')
		gooey.dispose()
	})

	test('removed invalid shadows stay none', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		const settings = gooey.element.querySelector('.gooey-settings-folder')!
		expect(getComputedStyle(settings).boxShadow).toBe('none')

		const select = gooey.addSelect('pick', { value: 'a', options: ['a', 'b'] })
		select.selectController.open()
		expect(getComputedStyle(select.elements.controllers.select.dropdown).boxShadow).toBe('none')
		select.selectController.close()
		gooey.dispose()
	})

	test('performance settings round-trip through storage', () => {
		const storage = { key: GOOEY_PERF_KEY, performance: true }
		const a = G.addGooey({
			title: 'perf-roundtrip',
			storage,
			performance: { shadows: 4, blur: true },
		})
		a.performance = { shadows: 2, blur: false }
		a.dispose()

		const b = G.addGooey({
			title: 'perf-roundtrip',
			storage,
			performance: { shadows: 4, blur: true },
		})
		expect(b.performance.shadows).toBe(2)
		expect(b.performance.blur).toBe(false)
		b.dispose()
	})

	test('performance persists with storage.theme off', () => {
		const storage = { key: GOOEY_PERF_KEY, theme: false }
		const a = G.addGooey({ title: 'perf-no-theme', storage })
		a.performance = { shadows: 2, blur: false }
		a.dispose()
		expect(
			Object.keys(localStorage).filter(k => /::(activeTheme|mode|themes)$/.test(k)),
		).toEqual([])

		const b = G.addGooey({ title: 'perf-no-theme', storage })
		expect(b.performance).toEqual({ shadows: 2, blur: false, opaque: false })
		b.dispose()
	})

	test("a child gooey's performance is its parent's, stamped on both wrappers", () => {
		const parent = G.addGooey({ title: 'perf-parent' })
		const child = G.addGooey({ title: 'perf-child', parentGooey: parent })
		child.performance = { shadows: 1, blur: false }
		expect(parent.performance).toEqual({ shadows: 1, blur: false, opaque: false })
		for (const g of [parent, child]) {
			const wrapper = g.element.closest('.gooey-wrapper')!
			expect(wrapper.getAttribute('data-shadows')).toBe('1')
			expect(wrapper.getAttribute('data-blur')).toBe('off')
		}
		child.dispose()
		parent.dispose()
	})

	test('a whole-shadow var replaces the layer stack, and only level 0 reaches it', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		gooey.addNumber('n', 0.5, { min: 0, max: 1 })
		const range = gooey.element.querySelector<HTMLElement>('input.gooey-input-number-range')!
		gooey.element.style.setProperty(
			'--gooey-input-number-range_box-shadow',
			'0 0 1px red, 0 0 2px red, 0 0 3px red',
		)
		finishAnimations(range)
		expect(countShadowLayers(rangeShadow(gooey))).toBe(3)
		gooey.performance = { shadows: 1 }
		finishAnimations(range)
		expect(countShadowLayers(rangeShadow(gooey))).toBe(3)
		gooey.performance = { shadows: 0 }
		finishAnimations(range)
		expect(rangeShadow(gooey)).toBe('none')
		gooey.dispose()
	})

	test('storage.performance off persists nothing', () => {
		const storage = { key: GOOEY_PERF_KEY, performance: false }
		const a = G.addGooey({ title: 'perf-off', storage })
		a.performance = { shadows: 2, blur: false }
		a.dispose()
		expect(Object.keys(localStorage).filter(k => k.includes('::performance::'))).toEqual([])
	})

	test('settings performance inputs are not included in gooey.save()', () => {
		const gooey = G.addGooey({ storage: false })
		gooey.performance = { shadows: 1 }
		const preset = gooey.save('snapshot')
		const raw = JSON.stringify(preset.data)
		expect(raw).not.toContain('gooey_settings__ui_folder__shadows')
		expect(raw).not.toContain('gooey_settings__ui_folder__blur')
		gooey.dispose()
	})

	test('picking a theme in settings records no undo step', () => {
		const gooey = G.addGooey({ storage: false })
		const um = gooey._undoManager

		gooey.addNumber('probe', 0)
		gooey.allInputs.get('probe')!.set(1)
		const steps = um.stack.length
		expect(steps).toBeGreaterThan(0)

		const themeInput = [...gooey.elements.settingsFolder.allInputs.values()].find(
			i => i.title === 'theme',
		) as import('../inputs/InputSelect').InputSelect<any> | undefined
		expect(themeInput).toBeDefined()
		const other = themeInput!.options.find(o => o.label !== themeInput!.selected.value.label)!
		themeInput!.set(other.value)
		expect(themeInput!.selected.value.label).toBe(other.label)
		expect(um.stack.length).toBe(steps)
		gooey.dispose()
	})

	test('toggling blur in settings then undo leaves blur off', () => {
		const gooey = G.addGooey({ storage: false, settingsFolder: { closed: false } })
		const um = gooey._undoManager
		const steps = um.stack.length

		gooey.addNumber('probe', 0)
		gooey.allInputs.get('probe')!.set(1)
		expect(um.stack.length).toBeGreaterThan(steps)

		const umSteps = um.stack.length
		gooey.elements.settingsFolder.open()
		const blurInput = [...gooey.elements.settingsFolder.allInputs.values()].find(
			i => i.opts.presetId === 'gooey_settings__ui_folder__blur',
		)
		expect(blurInput).toBeDefined()
		blurInput!.set(false)
		expect(gooey.performance.blur).toBe(false)
		expect(um.stack.length).toBe(umSteps)

		um.undo()
		expect(gooey.performance.blur).toBe(false)
		gooey.dispose()
	})

	test('out-of-range performance values are clamped', () => {
		const gooey = G.addGooey({
			themeMode: 'dark',
			performance: { shadows: 99 as GooeyShadowLayers, blur: true },
		})
		expect(gooey.performance.shadows).toBe(4)
		gooey.performance = { shadows: -3 as GooeyShadowLayers }
		expect(gooey.performance.shadows).toBe(0)
		gooey.dispose()
	})

	test('themer shadows clamp on every state write path', () => {
		const themer = new Themer(document.createElement('div'))
		// @ts-expect-error common direct assignment path
		themer.shadows.value = 9
		expect(themer.shadows.value).toBe(4)
		themer.shadows.update(() => -3 as GooeyShadowLayers)
		expect(themer.shadows.value).toBe(0)
		themer.shadows.set(2.6 as GooeyShadowLayers)
		expect(themer.shadows.value).toBe(3)
		// @ts-expect-error common direct assignment path
		themer.blur.value = 0
		expect(themer.blur.value).toBe(false)
		themer.dispose()
	})

	test('a shadows value that is not a finite number is the default, never NaN or 0', () => {
		const el = document.createElement('div')
		const themer = new Themer(el, { performance: { shadows: 2 } })
		expect(el.getAttribute('data-shadows')).toBe('2')
		for (const bad of [NaN, null, undefined, 'x', Infinity]) {
			themer.shadows.set(2)
			themer.shadows.set(bad as GooeyShadowLayers)
			expect(themer.shadows.value).toBe(4)
			expect(el.getAttribute('data-shadows')).toBe('4')
		}
		themer.dispose()

		localStorage.setItem(THEMER_PERF_KEY + '::performance::shadows', 'null')
		localStorage.setItem(THEMER_PERF_KEY + '::performance::blur', 'null')
		const stored = new Themer(document.createElement('div'), {
			localStorageKey: THEMER_PERF_KEY,
		})
		expect(stored.shadows.value).toBe(4)
		expect(stored.blur.value).toBe(true)
		stored.dispose()
	})

	test('themer with localStorageKey does not persist performance until touched', () => {
		const key = THEMER_PERF_KEY + '-pristine'
		const themer = new Themer(document.createElement('div'), { localStorageKey: key })
		expect(localStorage.getItem(key + '::performance::shadows')).toBeNull()
		expect(localStorage.getItem(key + '::performance::blur')).toBeNull()
		themer.shadows.subscribe(() => {})
		expect(localStorage.getItem(key + '::performance::shadows')).toBeNull()
		expect(localStorage.getItem(key + '::performance::blur')).toBeNull()
		themer.dispose()
		for (const k of Object.keys(localStorage)) {
			if (k.startsWith(key)) localStorage.removeItem(k)
		}
	})

	test('persisted out-of-range shadows load clamped on a new Themer', () => {
		localStorage.setItem(THEMER_PERF_KEY + '::performance::shadows', '9')
		const themer = new Themer(document.createElement('div'), {
			localStorageKey: THEMER_PERF_KEY,
		})
		expect(themer.shadows.value).toBe(4)
		themer.dispose()
	})
})

/** The alpha of a computed colour: `rgb(…)` is 1, `rgba(…, a)` and `color(srgb … / a)` are `a`. */
const alphaOf = (color: string) => {
	// A format this doesn't know must never read as solid.
	if (!/^(?:rgba?|color)\(.*\)$/.test(color)) throw new Error(`alphaOf: not a colour: ${color}`)
	const slash = color.match(/\/\s*([\d.e+-]+)\s*\)$/)
	if (slash) return Number(slash[1])
	const rgba = color.match(/^rgba\((?:[^,]+,){3}\s*([\d.e+-]+)\)$/)
	if (rgba) return Number(rgba[1])
	if (/^rgba\(/.test(color)) throw new Error(`alphaOf: unread rgba: ${color}`)
	return 1
}

/** Every colour inside a computed `background-image`. */
const coloursIn = (image: string) => image.match(/(?:rgba?|color)\([^()]*\)/g) ?? []

describe('performance.opaque', () => {
	const wrapperOf = (gooey: ReturnType<GooeyTest['addGooey']>) =>
		gooey.element.closest<HTMLElement>('.gooey-wrapper')!

	test('off by default, and the panel is see-through as before', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		expect(gooey.performance.opaque).toBe(false)
		expect(wrapperOf(gooey).getAttribute('data-opaque')).toBe('off')

		const root = getComputedStyle(gooey.element)
		expect(alphaOf(root.backgroundColor)).toBeLessThan(1)
		expect(root.backgroundImage).toBe('none')
		expect(getComputedStyle(rootContent(gooey)).backdropFilter).not.toBe('none')
		gooey.dispose()
	})

	for (const themeMode of ['dark', 'light'] as const) {
		test(`on, the ${themeMode} panel is solid and nothing is blurred behind it`, () => {
			const gooey = G.addGooey({ themeMode })
			gooey.addNumber('n', 0.5, { min: 0, max: 1 })
			gooey.performance = { opaque: true }
			expect(wrapperOf(gooey).getAttribute('data-opaque')).toBe('on')
			// Blur is still "on"; opaque alone turns the filter off.
			expect(gooey.performance.blur).toBe(true)

			const root = getComputedStyle(gooey.element)
			expect(alphaOf(root.backgroundColor)).toBe(1)
			expect(getComputedStyle(rootContent(gooey)).backdropFilter).toBe('none')

			// The one number every see-through background of the theme is mixed at, over the
			// themer's inline value.
			const opacity = () =>
				getComputedStyle(wrapperOf(gooey)).getPropertyValue('--gooey-opacity').trim()
			expect(opacity()).toBe('1')
			// And it reached the theme's colours: the folder background, which the root now
			// paints as its image, was mixed with `transparent` and is solid.
			const folder = coloursIn(root.backgroundImage)
			expect(folder.length).toBe(2)
			for (const colour of folder) expect(alphaOf(colour)).toBe(1)

			// A mode switch rewrites the themer's inline variables; opaque holds through it.
			gooey.themer.mode.set(themeMode === 'dark' ? 'light' : 'dark')
			expect(opacity()).toBe('1')
			for (const colour of coloursIn(getComputedStyle(gooey.element).backgroundImage)) {
				expect(alphaOf(colour)).toBe(1)
			}

			gooey.performance = { opaque: false }
			expect(opacity()).toBe('0.95')
			expect(alphaOf(getComputedStyle(gooey.element).backgroundColor)).toBeLessThan(1)
			gooey.dispose()
		})
	}

	test('opaque from the options is on from the first paint', () => {
		const gooey = G.addGooey({ themeMode: 'dark', performance: { opaque: true } })
		expect(gooey.performance).toEqual({ shadows: 4, blur: true, opaque: true })
		expect(wrapperOf(gooey).getAttribute('data-opaque')).toBe('on')
		expect(alphaOf(getComputedStyle(gooey.element).backgroundColor)).toBe(1)
		gooey.dispose()
	})

	test("on, a theme's own see-through root still gets a solid colour under it", () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		// A custom theme writing a literal alpha, which `--gooey-opacity` never reaches.
		wrapperOf(gooey).style.setProperty('--gooey-folder_background', 'rgba(255, 0, 0, 0.2)')
		gooey.performance = { opaque: true }
		const root = getComputedStyle(gooey.element)
		expect(alphaOf(root.backgroundColor)).toBe(1)
		expect(root.backgroundImage).toContain('rgba(255, 0, 0, 0.2)')
		gooey.dispose()
	})

	test('on, an open select menu is solid and unblurred', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		const select = gooey.addSelect('pick', { value: 'a', options: ['a', 'b'] })
		select.selectController.open()
		const dropdown = select.elements.controllers.select.dropdown
		expect(alphaOf(getComputedStyle(dropdown).backgroundColor)).toBeLessThan(1)

		gooey.performance = { opaque: true }
		finishAnimations(dropdown)
		const style = getComputedStyle(dropdown)
		expect(alphaOf(style.backgroundColor)).toBe(1)
		expect(style.backdropFilter).toBe('none')

		// A theme with a see-through header colour still gets a solid menu.
		wrapperOf(gooey).style.setProperty(
			'--gooey-folder-header_background',
			'rgba(255, 0, 0, 0.2)',
		)
		expect(alphaOf(getComputedStyle(dropdown).backgroundColor)).toBe(1)
		expect(getComputedStyle(dropdown).backgroundImage).toContain('rgba(255, 0, 0, 0.2)')
		select.selectController.close()
		gooey.dispose()
	})

	test('round-trips through storage, and is stamped on a child gooey too', () => {
		const storage = { key: GOOEY_PERF_KEY, performance: true }
		const a = G.addGooey({ title: 'perf-opaque', storage })
		a.performance = { opaque: true }
		a.dispose()

		const b = G.addGooey({ title: 'perf-opaque', storage })
		expect(b.performance.opaque).toBe(true)
		const child = G.addGooey({ title: 'perf-opaque-child', parentGooey: b })
		expect(wrapperOf(child).getAttribute('data-opaque')).toBe('on')
		child.dispose()
		b.dispose()
	})

	test('the settings switch sets it, follows it, and stays out of presets and undo', () => {
		const gooey = G.addGooey({ storage: false, settingsFolder: { closed: false } })
		const input = [...gooey.elements.settingsFolder.allInputs.values()].find(
			i => i.opts.presetId === 'gooey_settings__ui_folder__opaque',
		)!
		expect(input).toBeDefined()
		// The stack is recording: a value of the person's own lands on it.
		const before = gooey._undoManager.stack.length
		gooey.addNumber('probe', 0)
		gooey.allInputs.get('probe')!.set(1)
		const steps = gooey._undoManager.stack.length
		expect(steps).toBeGreaterThan(before)

		input.set(true)
		expect(gooey.performance.opaque).toBe(true)
		expect(gooey._undoManager.stack.length).toBe(steps)

		gooey.performance = { opaque: false }
		expect(input.state.value).toBe(false)
		expect(JSON.stringify(gooey.save('snapshot').data)).not.toContain('__opaque')
		gooey.dispose()
	})

	test('a stored value that is not a boolean is the default', () => {
		localStorage.setItem(THEMER_PERF_KEY + '::performance::opaque', 'null')
		const themer = new Themer(document.createElement('div'), {
			localStorageKey: THEMER_PERF_KEY,
		})
		expect(themer.opaque.value).toBe(false)
		themer.dispose()
	})
})
