import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import PanelColumn from '../../../src/page/components/PanelColumn.vue'
import columnSource from '../../../src/page/components/PanelColumn.vue?raw'
import { panelsState, translate } from '../application/views/column-fixtures'
import { installComponentStyle } from './fixtures/component-style'
import { installThemeTokens, themeToken, themeTokenInPixels } from './fixtures/theme-tokens'
import { mountWithUi, type Harness } from './fixtures/ui-harness'

describe('PanelColumn layout contract', () => {
  let removeStyle = (): void => undefined
  let removeTokens = (): void => undefined
  beforeEach(() => {
    removeStyle = installComponentStyle(columnSource)
    removeTokens = installThemeTokens()
  })
  afterEach(() => {
    removeStyle()
    removeTokens()
    document.body.innerHTML = ''
  })

  const mountAttached = (): Harness => mountWithUi(PanelColumn, { state: panelsState(), translate, attach: true })

  it('fixes the list to ten rows and contains its layout and paint', () => {
    const { wrapper } = mountAttached()
    expect(getComputedStyle(wrapper.get('.omk-rows').element).height).toBe(`calc(${themeToken('visible-rows')} * ${themeTokenInPixels('row-height')} + ${themeTokenInPixels('space-3')})`)
    const column = getComputedStyle(wrapper.get('.omk-column').element)
    expect(column.contain).toBe('layout paint')
    expect(column.width).toBe(themeTokenInPixels('column-width'))
  })

  it('uses no opacity, filter or gradient of its own', () => {
    const { wrapper } = mountAttached()
    const column = wrapper.get('.omk-column').element
    for (const element of [column, ...column.querySelectorAll('*')]) {
      const style = getComputedStyle(element)
      expect(['', '1']).toContain(style.opacity)
      expect(['', 'none']).toContain(style.filter)
      expect(['', 'none']).toContain(style.backdropFilter)
      expect(style.backgroundImage).not.toContain('gradient')
    }
  })
})
