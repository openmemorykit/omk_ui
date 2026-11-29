import { describe, expect, it } from 'vitest'
import { utf8ByteLength } from '../../src/shared/utf8-byte-length'

const LONE_HIGH_SURROGATE = '\ud83d'
const LONE_LOW_SURROGATE = '\ude00'
const ASCII_STACK = 'at paint (page.js:1:1)'
const TWO_BYTES = 2
const THREE_BYTES = 3
const FOUR_BYTES = 4
const REPLACEMENT_CHARACTER_BYTES = THREE_BYTES

function encodedLength(text: string): number {
  return new TextEncoder().encode(text).length
}

describe('utf8ByteLength', () => {
  it.each([
    ['empty text', '', 0],
    ['ascii', ASCII_STACK, ASCII_STACK.length],
    ['a two-byte letter', 'é', TWO_BYTES],
    ['a three-byte sign', '€', THREE_BYTES],
    ['an emoji written as a surrogate pair', '😀', FOUR_BYTES],
    ['a mix of every width', 'aé€😀', 1 + TWO_BYTES + THREE_BYTES + FOUR_BYTES],
    ['a lone high surrogate as the replacement character', LONE_HIGH_SURROGATE, REPLACEMENT_CHARACTER_BYTES],
  ])('counts %s', (_name, text, bytes) => {
    expect(utf8ByteLength(text)).toBe(bytes)
    expect(encodedLength(text)).toBe(bytes)
  })

  it.each([
    ['a lone high surrogate', LONE_HIGH_SURROGATE],
    ['a lone low surrogate', LONE_LOW_SURROGATE],
    ['a low surrogate before a high one', `${LONE_LOW_SURROGATE}${LONE_HIGH_SURROGATE}`],
  ])('counts %s as the replacement character, like TextEncoder', (_name, text) => {
    expect(utf8ByteLength(text)).toBe(encodedLength(text))
  })

  it('agrees with TextEncoder on every code unit and on surrogate pairs', () => {
    const everyUnit = Array.from({ length: 0x10000 }, (_unused, unit) => String.fromCharCode(unit)).join('')
    expect(utf8ByteLength(everyUnit)).toBe(encodedLength(everyUnit))
    expect(utf8ByteLength('😀a😀')).toBe(encodedLength('😀a😀'))
  })
})
