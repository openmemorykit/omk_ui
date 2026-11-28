import { describe, expect, it } from 'vitest'
import { PRINTABLE_MAX_LENGTH, printable } from '../../src/shared/printable'

const EXCESS = 50

describe('printable text', () => {
  it('turns line breaks and control characters into spaces', () => {
    expect(printable('a\nb\r\nc\td\u0007e')).toBe('a b  c d e')
  })

  it('removes the invisible formatting characters, such as bidirectional controls', () => {
    expect(printable('a\u202Eb\u200Bc\u2066d')).toBe('a b c d')
  })

  it('neutralises the FiveM colour codes', () => {
    expect(printable('^1red ^9 ^x')).toBe('^ 1red ^ 9 ^x')
  })

  it('cuts a text that is too long', () => {
    expect(printable('z'.repeat(PRINTABLE_MAX_LENGTH + EXCESS))).toHaveLength(PRINTABLE_MAX_LENGTH)
  })
})
