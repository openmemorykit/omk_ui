const TRAILING_HALF_PAIR = /\p{Cs}$/u

export function cutText(text: string, maxLength: number): string {
  return text.slice(0, maxLength).replace(TRAILING_HALF_PAIR, '')
}
