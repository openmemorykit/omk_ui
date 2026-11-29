const ONE_BYTE_BELOW = 0x80
const TWO_BYTES_BELOW = 0x800
const HIGH_SURROGATE_FIRST = 0xd800
const HIGH_SURROGATE_LAST = 0xdbff
const LOW_SURROGATE_FIRST = 0xdc00
const LOW_SURROGATE_LAST = 0xdfff
const TWO_BYTES = 2
const THREE_BYTES = 3
const SURROGATE_PAIR_BYTES = 4

function isHighSurrogate(unit: number): boolean {
  return unit >= HIGH_SURROGATE_FIRST && unit <= HIGH_SURROGATE_LAST
}

function isLowSurrogate(unit: number): boolean {
  return unit >= LOW_SURROGATE_FIRST && unit <= LOW_SURROGATE_LAST
}

function singleUnitBytes(unit: number): number {
  if (unit < ONE_BYTE_BELOW) return 1
  return unit < TWO_BYTES_BELOW ? TWO_BYTES : THREE_BYTES
}

export function utf8ByteLength(text: string): number {
  let bytes = 0
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index)
    const pairsWithNext = isHighSurrogate(unit) && isLowSurrogate(text.charCodeAt(index + 1))
    bytes += pairsWithNext ? SURROGATE_PAIR_BYTES : singleUnitBytes(unit)
    if (pairsWithNext) index += 1
  }
  return bytes
}
