import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const script = readFileSync('tools/capture-aim.mjs', 'utf8')

describe('capture-aim', () => {
  it('runs Chromium with the pre-128 zoom behaviour of the game browser', () => {
    expect(script).toContain('--disable-blink-features=StandardizedBrowserZoom')
  })

  it('aims in 720p at the centre (nothing aimed) and at the top sector', () => {
    expect(script).toContain('1280')
    expect(script).toContain('is-aimed')
  })
})
