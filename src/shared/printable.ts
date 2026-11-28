export const PRINTABLE_MAX_LENGTH = 200
const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}\u2028\u2029]/gu
const COLOUR_CODE = /\^(?=\d)/g

export function printable(text: string): string {
  return text.replace(CONTROL_CHARACTERS, ' ').replace(COLOUR_CODE, '^ ').slice(0, PRINTABLE_MAX_LENGTH)
}
