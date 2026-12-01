import { describe, expect, it } from 'vitest'
import { fillPlaceholders } from '../../../src/shared/locales/placeholders'

describe('fillPlaceholders', () => {
  it('fills each named placeholder, every time it appears', () => {
    expect(fillPlaceholders('{a} and {b} and {a}', new Map([['a', '1'], ['b', '2']]))).toBe('1 and 2 and 1')
  })

  it('leaves a placeholder with no value visible', () => {
    expect(fillPlaceholders('{a} {missing}', new Map([['a', '1']]))).toBe('1 {missing}')
  })

  it('does not read a prototype name as a value', () => {
    expect(fillPlaceholders('{constructor}', new Map())).toBe('{constructor}')
  })
})
