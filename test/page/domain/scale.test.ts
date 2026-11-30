import { describe, expect, it } from 'vitest'
import { COLUMN_MAX_WIDTH_SHARE, COLUMN_WIDTH, RADIAL_DIAMETER, RADIAL_MAX_HEIGHT_SHARE, SCALE_FLOOR, LEGEND_BOTTOM_REM, LEGEND_GAP_REM, computeRadialFit, computeScale, ROOT_FONT_BASE_PX } from '../../../src/page/domain/scale'

const PRECISION = 3
const HALF = 2
const ROOT_PX = 16
const TOLERANCE = 0.001
const SMALL_HEIGHT = 720
const TINY = { width: 300, height: 100 }

interface ScaleCase {
  readonly width: number
  readonly height: number
  readonly serverScale: number
  readonly expected: number
}

const CASES: readonly ScaleCase[] = [
  { width: 1280, height: 720, serverScale: 0.9, expected: 0.8 },
  { width: 1280, height: 720, serverScale: 1, expected: 0.8 },
  { width: 1920, height: 1080, serverScale: 0.9, expected: 0.9 },
  { width: 1920, height: 1080, serverScale: 1, expected: 1 },
  { width: 1920, height: 1080, serverScale: 1.1, expected: 1.1 },
  { width: 1440, height: 1080, serverScale: 1.1, expected: 1.1 },
  { width: 2560, height: 1440, serverScale: 1, expected: 1.333 },
  { width: 3840, height: 2160, serverScale: 1.1, expected: 2.2 },
]

const TALL = { width: 10000, height: 2000, serverScale: 2 }
const NARROW = { width: 1500, height: 2160, serverScale: 2 }
const SMALL = { width: 800, height: 600, serverScale: 1 }

describe('computeScale', () => {
  it.each(CASES)('$width x $height at server scale $serverScale gives $expected', ({ width, height, serverScale, expected }) => {
    expect(computeScale(width, height, serverScale)).toBeCloseTo(expected, PRECISION)
  })

  it('caps by the radial height share', () => {
    expect(computeScale(TALL.width, TALL.height, TALL.serverScale)).toBeCloseTo((RADIAL_MAX_HEIGHT_SHARE * TALL.height) / RADIAL_DIAMETER, PRECISION)
  })

  it('caps by the column width share', () => {
    expect(computeScale(NARROW.width, NARROW.height, NARROW.serverScale)).toBeCloseTo((COLUMN_MAX_WIDTH_SHARE * NARROW.width) / COLUMN_WIDTH, PRECISION)
  })

  it('lets the floor win over the cap', () => {
    expect(computeScale(SMALL.width, SMALL.height, SMALL.serverScale)).toBe(SCALE_FLOOR)
  })

  describe('non-finite inputs', () => {
    const base = { width: 1920, height: 1080, serverScale: 1 }
    const BAD_VALUES = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
    const FIELDS = ['width', 'height', 'serverScale'] as const

    for (const field of FIELDS) {
      it.each(BAD_VALUES)(`returns the floor when ${field} is %f`, (bad) => {
        const input = { ...base, [field]: bad }
        expect(computeScale(input.width, input.height, input.serverScale)).toBe(SCALE_FLOOR)
      })
    }
  })
})

describe('computeRadialFit', () => {
  const FIT_CASES = [
    { width: 1280, height: 720, expected: 0.8585 },
    { width: 1600, height: 900, expected: 1 },
    { width: 1920, height: 1080, expected: 1 },
    { width: 2560, height: 1440, expected: 1 },
  ]

  it.each(FIT_CASES)('is $expected at $width x $height with theme.scale 1', ({ width, height, expected }) => {
    expect(computeRadialFit(width, height, 1)).toBeCloseTo(expected, PRECISION + 1)
  })

  it('keeps the top of the sub-ring under the legend plus its gap at every table resolution', () => {
    for (const { width, height } of FIT_CASES) {
      const scale = computeScale(width, height, 1)
      const radialTop = height / HALF - (RADIAL_DIAMETER / HALF) * scale * computeRadialFit(width, height, 1)
      expect(radialTop).toBeGreaterThanOrEqual((LEGEND_BOTTOM_REM + LEGEND_GAP_REM) * ROOT_PX * scale - TOLERANCE)
    }
  })

  it('never reaches zero, even in a window lower than the legend', () => {
    expect(computeRadialFit(TINY.width, TINY.height, 1)).toBeGreaterThan(0)
  })

  it('shares the root font base with the theme view', () => {
    expect(ROOT_FONT_BASE_PX).toBe(ROOT_PX)
  })

  it('falls back on no reduction with a broken viewport', () => {
    expect(computeRadialFit(Number.NaN, SMALL_HEIGHT, 1)).toBe(1)
  })
})
