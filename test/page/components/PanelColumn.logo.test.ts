import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'
import { LOGO_REFUSAL_PREFIX } from '../../../src/page/application/logo-refusal'
import PanelColumn from '../../../src/page/components/PanelColumn.vue'
import { FromPage } from '../../../src/protocol/from-page'
import { panelsState, translate } from '../application/views/column-fixtures'
import { mountWithUi, type Harness } from './fixtures/ui-harness'

type State = ReturnType<typeof panelsState>

describe('PanelColumn logo size', () => {
  const LIMIT = 256
  const withLogo = (): State => {
    const state = panelsState()
    return { ...state, settings: { ...state.settings, logo: 'logo.png' } }
  }
  const loaded = async (harness: Harness, width: number, height: number): Promise<void> => {
    const image = harness.wrapper.get('img.omk-logo').element
    Object.defineProperty(image, 'naturalWidth', { value: width, configurable: true })
    Object.defineProperty(image, 'naturalHeight', { value: height, configurable: true })
    image.dispatchEvent(new Event('load'))
    await nextTick()
  }

  it('keeps a logo that fits the limit, and says nothing', async () => {
    const harness = mountWithUi(PanelColumn, { state: withLogo(), translate })
    await loaded(harness, LIMIT, LIMIT)
    expect(harness.wrapper.find('img.omk-logo').exists()).toBe(true)
    expect(harness.report).not.toHaveBeenCalled()
  })

  it.each([
    [LIMIT + 1, LIMIT],
    [LIMIT, LIMIT + 1],
  ])('refuses a logo of %i by %i, shows the monogram instead and writes one line', async (width, height) => {
    const harness = mountWithUi(PanelColumn, { state: withLogo(), translate })
    await loaded(harness, width, height)
    expect(harness.wrapper.find('img.omk-logo').exists()).toBe(false)
    expect(harness.wrapper.find('.omk-monogram').exists()).toBe(true)
    expect(harness.report).toHaveBeenCalledTimes(1)
    expect(harness.report).toHaveBeenCalledWith(expect.objectContaining({ type: FromPage.PageError, message: `${LOGO_REFUSAL_PREFIX} ${String(width)}x${String(height)} is above ${String(LIMIT)}x${String(LIMIT)}` }))
  })

  it('tries another logo once the configuration names one', async () => {
    const harness = mountWithUi(PanelColumn, { state: withLogo(), translate })
    await loaded(harness, LIMIT + 1, LIMIT)
    const state = harness.context.state.value
    harness.context.state.value = { ...state, settings: { ...state.settings, logo: 'other.png' } }
    await nextTick()
    expect(harness.wrapper.get('img.omk-logo').attributes('src')).toBe('../branding/other.png')
  })
})
