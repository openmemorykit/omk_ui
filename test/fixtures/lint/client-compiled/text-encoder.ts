export function byteCount(text: string): number {
  return new TextEncoder().encode(text).length
}
