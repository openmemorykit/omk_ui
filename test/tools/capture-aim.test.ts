import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RADIAL_RING_INNER, RADIAL_RING_OUTER } from '../../src/page/domain/radial-geometry'

const script = readFileSync('tools/capture-aim.mjs', 'utf8')
const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }

function constantOf(name: string): number {
  const found = new RegExp(`const ${name} = (\\d+)`).exec(script)
  return Number(found?.[1])
}

describe('capture-aim', () => {
  it('runs Chromium with the pre-128 zoom behaviour of the game browser', () => {
    expect(script).toContain('--disable-blink-features=StandardizedBrowserZoom')
  })

  it('aims in 720p on each sector, then checks that the centre keeps the aim in place', () => {
    expect(script).toContain('1280')
    expect(script).toContain('is-aimed')
    expect(script).toContain('as before')
  })

  it('uses the ring radii of the wheel geometry', () => {
    expect({ inner: constantOf('RING_INNER_UNITS'), outer: constantOf('RING_OUTER_UNITS') }).toStrictEqual({ inner: RADIAL_RING_INNER, outer: RADIAL_RING_OUTER })
  })

  it('is run by an npm script', () => {
    expect(packageJson.scripts['capture:aim']).toBe('node tools/capture-aim.mjs')
  })
})
