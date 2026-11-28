import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import PanelColumn from '../../../src/page/components/PanelColumn.vue'
import columnSource from '../../../src/page/components/PanelColumn.vue?raw'
import { panelsState, translate } from '../application/views/column-fixtures'
import { installComponentStyle } from './fixtures/component-style'
import { mountWithUi, type Harness } from './fixtures/ui-harness'

const VISIBLE_ROWS = 10
const ROW_HEIGHT = '40px'
const SPACE_THREE = '8px'
const COLUMN_WIDTH = '300px'

describe('PanelColumn layout contract', () => {
  let removeStyle = (): void => undefined
  beforeEach(() => {
    removeStyle = installComponentStyle(columnSource)
    const root = document.documentElement.style
    root.setProperty('--visible-rows', String(VISIBLE_ROWS))
    root.setProperty('--row-height', ROW_HEIGHT)
    root.setProperty('--space-3', SPACE_THREE)
    root.setProperty('--column-width', COLUMN_WIDTH)
  })
  afterEach(() => {
    removeStyle()
    document.documentElement.removeAttribute('style')
    document.body.innerHTML = ''
  })

  const mountAttached = (): Harness => mountWithUi(PanelColumn, { state: panelsState(), translate, attach: true })

  it('fixes the list to ten rows and contains its layout and paint', () => {
    const { wrapper } = mountAttached()
    expect(getComputedStyle(wrapper.get('.omk-rows').element).height).toBe(`calc(${String(VISIBLE_ROWS)} * ${ROW_HEIGHT} + ${SPACE_THREE})`)
    const column = getComputedStyle(wrapper.get('.omk-column').element)
    expect(column.contain).toBe('layout paint')
    expect(column.width).toBe(COLUMN_WIDTH)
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
