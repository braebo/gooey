import { describe, expect, test, beforeEach } from 'vitest'
import type { GooeyShadowLayers } from '../Gooey'
import { GooeyTest } from '../tests/Gooey/GooeyTest'
import { Themer } from './themer/Themer'

const THEMER_PERF_KEY = 'perf::themer-shadows'

beforeEach(() => {
	for (const k of Object.keys(localStorage)) {
		if (k.startsWith(THEMER_PERF_KEY)) localStorage.removeItem(k)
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

	test('performance.shadows 0 removes the inset shadow on a switch pseudo-element', () => {
		const gooey = G.addGooey({ themeMode: 'dark' })
		gooey.addSwitch('s', true)
		const sw = gooey.element.querySelector('.gooey-controller-switch')!
		expect(getComputedStyle(sw, '::after').boxShadow).not.toBe('none')
		gooey.performance = { shadows: 0 }
		finishAnimations(sw)
		expect(getComputedStyle(sw, '::after').boxShadow).toBe('none')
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
		const storage = { key: 'perf-perf', performance: true }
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
		const themer = new Themer(document.createElement('div'), { localStorageKey: THEMER_PERF_KEY })
		expect(themer.shadows.value).toBe(4)
		themer.dispose()
	})
})