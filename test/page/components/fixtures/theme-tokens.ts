import { readFileSync } from 'node:fs'
import { readTokens, remOf, tokenOf } from '../../theme/css-reading'

const ROOT_PIXELS = 16
const TOKENS_PATH = 'src/page/theme/tokens.css'

const themeTokens = readTokens(readFileSync(TOKENS_PATH, 'utf8'))

export const themeToken = (name: string): string => tokenOf(themeTokens, name)
export const themeTokenInPixels = (name: string): string => `${String((remOf(themeToken(name)) ?? Number.NaN) * ROOT_PIXELS)}px`

export function installThemeTokens(): () => void {
  const root = document.documentElement.style
  for (const [name, value] of themeTokens) root.setProperty(`--${name}`, value)
  return () => {
    for (const name of themeTokens.keys()) root.removeProperty(`--${name}`)
  }
}
