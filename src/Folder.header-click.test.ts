import { describe, expect, test } from 'vitest'

import { Gooey } from './Gooey'

const ICON =
	'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"><circle cx="7" cy="7" r="4"/></svg>'

function panel(title: string) {
	const gooey = new Gooey({ title, storage: false })
	const a = gooey.addFolder('a')
	const b = gooey.addFolder('b')
	a.addNumber('x', 1)
	b.addNumber('y', 1)
	const aBtn = a.addToolbarButton({ icon: ICON, className: 'test-a' }).element
	const bBtn = b.addToolbarButton({ icon: ICON, className: 'test-b' }).element
	return { gooey, a, b, aBtn, bBtn }
}

const fire = (el: Element, type: string) =>
	el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0 }))

const click = (el: Element) => {
	fire(el, 'pointerdown')
	fire(el, 'pointerup')
}

describe('folder header clicks', () => {
	test('a press and release on the header toggles the folder', () => {
		const p = panel('header toggles')
		const was = p.a.closed.value
		click(p.a.elements.header)
		expect(p.a.closed.value).toBe(!was)
		p.gooey.dispose()
	})

	test('a press and release on a toolbar button does not toggle, and the next header click does', () => {
		const p = panel('toolbar no toggle')
		const was = p.a.closed.value
		click(p.aBtn)
		expect(p.a.closed.value).toBe(was)
		click(p.a.elements.header)
		expect(p.a.closed.value).toBe(!was)
		p.gooey.dispose()
	})

	test("a sweep that ends on another folder's button leaves the first header's next click alone", () => {
		const p = panel('sweep across folders')
		const was = p.a.closed.value
		// Press on a's button, drag down, release on b's: the release never reaches a.
		fire(p.aBtn, 'pointerdown')
		fire(p.bBtn, 'pointerup')
		expect(p.a.closed.value).toBe(was)
		expect(p.b.closed.value).toBe(p.b.closed.value)

		click(p.a.elements.header)
		expect(p.a.closed.value).toBe(!was)
		p.gooey.dispose()
	})

	test('a press on a toolbar button after an unfinished header press does not leave a toggle armed', () => {
		const p = panel('stale armed toggle')
		const was = p.a.closed.value
		// A header press whose release landed elsewhere, then a toolbar press and release.
		fire(p.a.elements.header, 'pointerdown')
		click(p.aBtn)
		expect(p.a.closed.value).toBe(was)
		p.gooey.dispose()
	})
})
