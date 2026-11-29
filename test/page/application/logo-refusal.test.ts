import { describe, expect, it } from 'vitest'
import { LOGO_MAX_SIDE, LOGO_REFUSAL_PREFIX, logoRefusal } from '../../../src/page/application/logo-refusal'
import { FromPage } from '../../../src/protocol/from-page'

const SPEC_LIMIT = 256
const HALF_LIMIT = 128
const HUGE = 4096

const sizeLine = (width: number, height: number): string =>
  `${LOGO_REFUSAL_PREFIX} ${String(width)}x${String(height)} is above ${String(LOGO_MAX_SIDE)}x${String(LOGO_MAX_SIDE)}`

describe('refusal of a logo that is too large', () => {
  it('writes the limit of the spec, 256 by 256 pixels', () => {
    expect(LOGO_MAX_SIDE).toBe(SPEC_LIMIT)
  })

  it.each([
    [SPEC_LIMIT, SPEC_LIMIT],
    [1, 1],
    [HALF_LIMIT, SPEC_LIMIT],
    [0, 0],
  ])('keeps a logo of %i by %i pixels', (width, height) => {
    expect(logoRefusal(width, height)).toBeNull()
  })

  it.each([
    [SPEC_LIMIT + 1, SPEC_LIMIT],
    [SPEC_LIMIT, SPEC_LIMIT + 1],
    [HUGE, HUGE],
  ])('refuses a logo of %i by %i pixels, with a line that says why', (width, height) => {
    expect(logoRefusal(width, height)).toStrictEqual({ type: FromPage.PageError, message: sizeLine(width, height), stack: '' })
  })
})
