export function textOf(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes)
}
