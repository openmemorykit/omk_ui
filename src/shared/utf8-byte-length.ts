const ONE_BYTE_BELOW = 0x80
const TWO_BYTES_BELOW = 0x800
const THREE_BYTES_BELOW = 0x10000
const TWO_BYTES = 2
const THREE_BYTES = 3
const FOUR_BYTES = 4

function codePointBytes(codePoint: number): number {
  if (codePoint < ONE_BYTE_BELOW) return 1
  if (codePoint < TWO_BYTES_BELOW) return TWO_BYTES
  return codePoint < THREE_BYTES_BELOW ? THREE_BYTES : FOUR_BYTES
}

export function utf8ByteLength(text: string): number {
  let bytes = 0
  for (const character of text) bytes += codePointBytes(character.codePointAt(0) ?? 0)
  return bytes
}
