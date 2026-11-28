import { mount, type VueWrapper } from '@vue/test-utils'
import { PromptMode } from '@openmemorykit/ui/contract'
import { shallowRef } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import HoldPrompt from '../../../src/page/components/HoldPrompt.vue'
import holdPromptSource from '../../../src/page/components/HoldPrompt.vue?raw'
import { UI_CONTEXT } from '../../../src/page/components/use-ui'
import { createInitialState, type UiState } from '../../../src/page/domain/ui-state'
import { Modality } from '../../../src/protocol/intents'
import { PromptState } from '../../../src/protocol/page-vocabulary'
import { promptView } from '../../../src/page/application/views/prompt-view'
import { prompt, translate } from '../application/views/helpers'
import { REDUCED_MOTION_CUT_SELECTOR } from '../theme/reduced-motion'
import { installComponentStyle, keyframeEnds } from './fixtures/component-style'

const HOLD_MS = 1_500
const ARC_COUNT = 2
const HELD_AT_CANCEL = 0.62
const VIEWPORT = { width: 1920, height: 1080 }

function stateWith(mode: PromptMode, state: PromptState | null, overrides: Partial<UiState> = {}, heldFraction = 0): UiState {
  return { ...createInitialState(), prompt: { prompt: prompt(mode, HOLD_MS), state, holdMs: HOLD_MS, holdStartedAt: null, heldFraction }, ...overrides }
}

function render(state: UiState): VueWrapper {
  const context = { state: shallowRef(state), dispatch: (): void => undefined, translate, viewport: shallowRef(VIEWPORT) }
  return mount(HoldPrompt, { attachTo: document.body, global: { provide: { [UI_CONTEXT as symbol]: context } } })
}

describe('HoldPrompt', () => {
  it('renders nothing without a prompt', () => {
    expect(render(createInitialState()).find('[data-surface="prompt"]').exists()).toBe(false)
  })

  it('shows a simple prompt with its glyph and label, without hold word or ring', () => {
    const wrapper = render(stateWith(PromptMode.Press, null))
    const surface = wrapper.get('[data-surface="prompt"]')
    expect(surface.text()).toContain('Open door')
    expect(surface.text()).not.toContain('t:ui.prompt.hold')
    expect(surface.find('.omk-prompt__ring').exists()).toBe(false)
    expect(surface.find('[role="img"]').exists()).toBe(true)
  })

  it('shows the translated hold word and an idle ring for a hold prompt', () => {
    const surface = render(stateWith(PromptMode.Hold, null)).get('[data-surface="prompt"]')
    expect(surface.text()).toContain('t:ui.prompt.hold')
    expect(surface.get('.omk-prompt__ring').attributes('data-state')).toBe('idle')
  })

  it('animates the ring over the hold duration while holding, without any other message', () => {
    const ring = render(stateWith(PromptMode.Hold, PromptState.Holding)).get('.omk-prompt__ring')
    expect(ring.attributes('data-state')).toBe(PromptState.Holding)
    expect(ring.attributes('data-motion')).toBe('essential')
    expect(ring.attributes('style')).toContain(`--ring-ms: ${HOLD_MS}ms`)
  })

  it('keeps the ring arcs out of the reduced-motion cut', () => {
    const arcs = render(stateWith(PromptMode.Hold, PromptState.Holding)).findAll('.omk-prompt__arc')
    expect(arcs).toHaveLength(ARC_COUNT)
    for (const arc of arcs) expect(arc.element.matches(REDUCED_MOTION_CUT_SELECTOR)).toBe(false)
  })

  it('shows the cancelled ring', () => {
    const ring = render(stateWith(PromptMode.Hold, PromptState.Cancelled)).get('.omk-prompt__ring')
    expect(ring.attributes('data-state')).toBe(PromptState.Cancelled)
  })

  it('starts the recede of a cancelled ring where the hold stopped', () => {
    const ring = render(stateWith(PromptMode.Hold, PromptState.Cancelled, {}, HELD_AT_CANCEL)).get('.omk-prompt__ring')
    expect(ring.attributes('style')).toContain('--ring-right-from: 45deg')
    expect(ring.attributes('style')).toContain('--ring-left-from: 88.2deg')
    expect(ring.attributes('style')).toContain('--ring-ms: 80ms')
  })

  describe('with the stylesheet of the component', () => {
    let removeStyle = (): void => undefined
    beforeEach(() => {
      removeStyle = installComponentStyle(holdPromptSource)
    })
    afterEach(() => {
      removeStyle()
      document.body.innerHTML = ''
    })

    const arcOf = (wrapper: VueWrapper, half: 'right' | 'left'): Element => wrapper.get(`.omk-prompt__half--${half} .omk-prompt__arc`).element

    it('recedes each arc of a cancelled ring with its own animation, from where the hold stopped', () => {
      const wrapper = render(stateWith(PromptMode.Hold, PromptState.Cancelled, {}, HELD_AT_CANCEL))
      expect(getComputedStyle(arcOf(wrapper, 'right')).animation).toMatch(/^omk-ring-recede-right /)
      expect(getComputedStyle(arcOf(wrapper, 'left')).animation).toMatch(/^omk-ring-recede-left /)
      expect(keyframeEnds('omk-ring-recede-right').from).toBe('rotate(var(--ring-right-from))')
      expect(keyframeEnds('omk-ring-recede-left').from).toBe('rotate(var(--ring-left-from))')
    })

    it('ends the recede on the empty ring, the angles the view starts a hold with', () => {
      const empty = promptView(stateWith(PromptMode.Hold, null), translate)?.ringFrom
      expect(keyframeEnds('omk-ring-recede-right').to).toBe(`rotate(${String(empty?.right)}deg)`)
      expect(keyframeEnds('omk-ring-recede-left').to).toBe(`rotate(${String(empty?.left)}deg)`)
    })

    it('fills the arcs of a completed ring with the angles the view gives a full hold', () => {
      const full = promptView(stateWith(PromptMode.Hold, PromptState.Holding, {}, 1), translate)?.ringFrom
      const wrapper = render(stateWith(PromptMode.Hold, PromptState.Completed))
      expect(getComputedStyle(arcOf(wrapper, 'right')).transform).toBe(`rotate(${String(full?.right)}deg)`)
      expect(getComputedStyle(arcOf(wrapper, 'left')).transform).toBe(`rotate(${String(full?.left)}deg)`)
    })
  })

  it('shows the completed ring', () => {
    const ring = render(stateWith(PromptMode.Hold, PromptState.Completed)).get('.omk-prompt__ring')
    expect(ring.attributes('data-state')).toBe(PromptState.Completed)
  })

  it('uses the bound key on the keyboard and the pad glyph on a gamepad', () => {
    const bound = { radial: '', interact: 'F', pushToTalk: '' }
    expect(render(stateWith(PromptMode.Press, null, { binding: bound })).get('[role="img"]').text()).toBe('F')
    const pad = render(stateWith(PromptMode.Press, null, { modality: Modality.Gamepad })).get('[role="img"]')
    expect(pad.attributes('aria-label')).toBe('t:ui.glyph.pad.dpad')
    expect(pad.classes()).toContain('omk-pad')
  })

  it('anchors the prompt against the column side', () => {
    const base = stateWith(PromptMode.Press, null)
    const left = { ...base, settings: { ...base.settings, side: 'right' as const } }
    expect(render(base).attributes('data-column-side')).toBe('left')
    expect(render(left).attributes('data-column-side')).toBe('right')
  })
})
