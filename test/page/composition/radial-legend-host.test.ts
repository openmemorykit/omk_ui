import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const host = /\.omk-app__radial-legend \{[^}]*\}/u.exec(readFileSync('src/page/App.vue', 'utf8'))?.[0] ?? ''

describe('radial legend host', () => {
  it('spans the whole width so the legend never wraps on a second line', () => {
    expect(host).toContain('left: 0')
    expect(host).toContain('right: 0')
    expect(host).toContain('justify-content: center')
    expect(host).not.toContain('translateX')
  })

  it('keeps the entries on one line', () => {
    expect(host).toContain('white-space: nowrap')
    expect(readFileSync('src/page/App.vue', 'utf8')).toMatch(/\.omk-app__radial-legend \.omk-legend \{[^}]*flex-wrap: nowrap/u)
  })
})
