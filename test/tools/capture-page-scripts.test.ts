// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ESSENTIAL_MOTION_SELECTOR, freezePromptRing, PROMPT_RING_FRACTION, settleAnimations, surveyPage, surveyPageScript } from '../../tools/capture/page-scripts.mjs'

const RADIAL_SELECTOR = '.omk-radial'
const SVG_UNIT_SIZE = 19
const SCREEN_SCALE = 0.8
const BOX = { width: 100, height: 20, left: 0, top: 0, right: 100, bottom: 20, x: 0, y: 0, toJSON: () => ({}) }

const NO_PSEUDO = undefined

function stubLayout(pseudoStyle: Partial<CSSStyleDeclaration> | null = null): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(BOX)
  const real = globalThis.getComputedStyle.bind(globalThis)
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo = NO_PSEUDO) => {
    if (pseudo !== NO_PSEUDO && pseudoStyle !== null) return pseudoStyle as CSSStyleDeclaration
    const style = real(element)
    const realized: Record<string, string> = { visibility: 'visible', opacity: '1' }
    return new Proxy(style, { get: (target, key) => (typeof key === 'string' && key in realized ? realized[key] : Reflect.get(target, key, target)) })
  })
}

function textOf(survey: ReturnType<typeof surveyPage>, label: string) {
  return survey.texts.find((entry) => entry.text === label)
}

describe('surveyPage', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    stubLayout()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reads the computed font size of an HTML text as it is', () => {
    document.body.innerHTML = '<p style="font-size: 18px">Plain</p>'
    expect(textOf(surveyPage(RADIAL_SELECTOR), 'Plain')?.fontSize).toBe(18)
  })

  it('multiplies the font size of a text drawn in an SVG by the scale to the screen, so that 19 units are read as the pixels the player sees', () => {
    document.body.innerHTML = `<svg viewBox="0 0 10 10"><text style="font-size: ${SVG_UNIT_SIZE}px">Sector</text></svg>`
    const label = document.querySelector('text')
    if (label === null) throw new Error('text expected')
    Object.defineProperty(label, 'getScreenCTM', { value: () => ({ a: SCREEN_SCALE }) })
    expect(textOf(surveyPage(RADIAL_SELECTOR), 'Sector')?.fontSize).toBeCloseTo(SVG_UNIT_SIZE * SCREEN_SCALE)
  })

  it('keeps the font size of an SVG text whose matrix is unknown', () => {
    document.body.innerHTML = `<svg viewBox="0 0 10 10"><text style="font-size: ${SVG_UNIT_SIZE}px">Sector</text></svg>`
    const label = document.querySelector('text')
    if (label === null) throw new Error('text expected')
    Object.defineProperty(label, 'getScreenCTM', { value: () => null })
    expect(textOf(surveyPage(RADIAL_SELECTOR), 'Sector')?.fontSize).toBe(SVG_UNIT_SIZE)
  })

  it('is a short composition of named readers, not one long function', () => {
    const MAX_LINES = 40
    expect(surveyPage.toString().split('\n').length).toBeLessThanOrEqual(MAX_LINES)
  })

  it('gives the browser a script that carries every reader and returns the same survey as the direct call', () => {
    document.body.innerHTML = '<section data-surface="column" data-dimmed><p>Column</p></section><div class="omk-radial"></div><svg viewBox="0 0 10 10"><text>Sector</text></svg>'
    const script = surveyPageScript(RADIAL_SELECTOR)
    expect(typeof script).toBe('string')
    expect((0, eval)(script)).toEqual(surveyPage(RADIAL_SELECTOR))
  })

  it('reads whether the veil of the column is displayed', () => {
    document.body.innerHTML = '<section data-surface="column" data-dimmed><p>Column</p></section><div class="omk-radial"></div>'
    vi.restoreAllMocks()
    stubLayout({ backgroundColor: 'rgba(0, 0, 0, 0.75)', display: 'none' })
    expect(surveyPage(RADIAL_SELECTOR).column).toMatchObject({ dimmed: true, veilColor: 'rgba(0, 0, 0, 0.75)', veilDisplay: 'none' })
  })
})

interface FakeAnimation { effect: { target: { closest: (selector: string) => unknown }; getComputedTiming: () => { endTime: number } }; currentTime: number | null; paused: boolean; pause: () => void }

function fakeAnimation(inRing: boolean, endTime: number): FakeAnimation {
  const animation: FakeAnimation = {
    effect: { target: { closest: (selector: string) => (inRing && selector === '.omk-prompt__ring' ? {} : null) }, getComputedTiming: () => ({ endTime }) },
    currentTime: 0,
    paused: false,
    pause: () => void (animation.paused = true),
  }
  return animation
}

describe('freezePromptRing', () => {
  const HOLD_MS = 1_500
  const right = fakeAnimation(true, HOLD_MS / 2)
  const left = fakeAnimation(true, HOLD_MS)
  const elsewhere = fakeAnimation(false, 200)
  const root = { getAnimations: () => [right, left, elsewhere] } as unknown as Document

  it('holds both arcs of the ring at 62 % of the hold, measured on the longest of them', () => {
    expect(PROMPT_RING_FRACTION).toBe(0.62)
    expect(freezePromptRing(PROMPT_RING_FRACTION, root)).toBe(2)
    expect([right.paused, left.paused]).toEqual([true, true])
    expect(right.currentTime).toBeCloseTo(HOLD_MS * 0.62)
    expect(left.currentTime).toBeCloseTo(HOLD_MS * 0.62)
  })

  it('leaves every other animation alone', () => {
    expect(elsewhere.paused).toBe(false)
    expect(elsewhere.currentTime).toBe(0)
  })

  it('does nothing on a page without a ring', () => {
    expect(freezePromptRing(PROMPT_RING_FRACTION, { getAnimations: () => [elsewhere] } as unknown as Document)).toBe(0)
  })
})

describe('settleAnimations', () => {
  const finiteOn = (target: Element, finished: Promise<unknown>): object => ({ effect: { target, getComputedTiming: () => ({ iterations: 1 }) }, finished })
  const infiniteOn = (target: Element): object => ({ effect: { target, getComputedTiming: () => ({ iterations: Infinity }) }, finished: new Promise(() => undefined) })

  it('waits for the finite animations only, and not for those of an essential indicator or an endless one', async () => {
    document.body.innerHTML = '<div data-motion="essential"><span id="inside"></span></div><p id="plain"></p><i id="endless"></i>'
    const element = (id: string): Element => document.getElementById(id) as Element
    let settled = false
    const plain = finiteOn(element('plain'), Promise.resolve().then(() => void (settled = true)))
    const essential = finiteOn(element('inside'), new Promise(() => undefined))
    Object.defineProperty(document, 'getAnimations', { value: () => [plain, essential, infiniteOn(element('endless'))], configurable: true })
    await settleAnimations(ESSENTIAL_MOTION_SELECTOR)
    delete (document as { getAnimations?: unknown }).getAnimations
    expect(settled).toBe(true)
  })

  it('takes the selector of the essential motion from the one constant of the survey', () => {
    expect(ESSENTIAL_MOTION_SELECTOR).toBe('[data-motion="essential"], .omk-spinner')
    expect(readFileSync('tools/capture/page-scripts.mjs', 'utf8').split(ESSENTIAL_MOTION_SELECTOR)).toHaveLength(2)
  })
})

describe('capture.mjs', () => {
  const source = readFileSync('tools/capture.mjs', 'utf8')

  it('freezes the ring of the prompt after the animations settled and before the survey', () => {
    const settled = source.indexOf('page.evaluate(settleAnimations, ESSENTIAL_MOTION_SELECTOR)')
    const frozen = source.indexOf('page.evaluate(freezePromptRing, PROMPT_RING_FRACTION)')
    const surveyed = source.indexOf('page.evaluate(surveyPageScript(')
    expect(settled).toBeGreaterThan(-1)
    expect(frozen).toBeGreaterThan(settled)
    expect(surveyed).toBeGreaterThan(frozen)
  })
})
