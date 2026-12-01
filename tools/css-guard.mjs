import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { firstArgument, isMainModule } from './main-module.mjs'

const BOUNDARY = String.raw`(?<![\w-])`
const MATH_FUNCTIONS = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2']
const LONE_PROPERTIES = ['translate', 'rotate', 'scale']
const WRAPPING_AT_RULES = /^@(?:media|supports|layer)\b/
const KEYFRAMES_AT_RULE = /^@(?:-\w+-)?keyframes\b/
const URL_OPENING = 'url('
const Char = { Slash: '/', Star: '*', DoubleQuote: '"', SingleQuote: "'", Backslash: '\\', CloseParen: ')', OpenBrace: '{', CloseBrace: '}', Semicolon: ';' }
const BlockKind = { Keyframes: 'keyframes', Frame: 'frame', Wrapper: 'wrapper', Rule: 'rule' }
const ESCAPED_LENGTH = 2
const PLAIN_LENGTH = 1
const COMMENT_END = '*/'

const RULES = [
  [':has(', /:has\(/],
  ['color-mix(', /color-mix\(/],
  ['@container', /@container\b/],
  ['backdrop-filter', /backdrop-filter/],
  ['blur(', /blur\(/],
  ['drop-shadow(', /drop-shadow\(/],
  ['unité dvh/svh/lvh', /\d(?:d|s|l)vh\b/],
  ['text-wrap: balance', /text-wrap\s*:\s*balance/],
  ...LONE_PROPERTIES.map((name) => [`propriété ${name} seule`, new RegExp(String.raw`(?:^|[{;\s])${name}\s*:`)]),
  ...MATH_FUNCTIONS.map((name) => [`${name}(`, new RegExp(`${BOUNDARY}${name}\\(`)]),
  ['linear(', new RegExp(`${BOUNDARY}linear\\(`)],
  ['oklch(', /oklch\(/],
  ['oklab(', /oklab\(/],
  ['@starting-style', /@starting-style/],
  [':modal', /:modal\b/],
  ['linear-gradient(', /linear-gradient\(/],
  ['radial-gradient(', /radial-gradient\(/],
  ['conic-gradient(', /conic-gradient\(/],
]

function skipComment(css, start) {
  const end = css.indexOf(COMMENT_END, start + COMMENT_END.length)
  return end === -1 ? css.length : end + COMMENT_END.length
}

function skipString(css, start) {
  const quote = css[start]
  let at = start + 1
  while (at < css.length && css[at] !== quote) at += css[at] === Char.Backslash ? ESCAPED_LENGTH : PLAIN_LENGTH
  return at + 1
}

function skipUrl(css, start) {
  let at = start + URL_OPENING.length
  while (at < css.length && css[at] !== Char.CloseParen) {
    at = css[at] === Char.DoubleQuote || css[at] === Char.SingleQuote ? skipString(css, at) : at + 1
  }
  return at + 1
}

export function stripCss(css) {
  let out = ''
  let at = 0
  while (at < css.length) {
    const char = css[at]
    if (char === Char.Slash && css[at + 1] === Char.Star) {
      at = skipComment(css, at)
    } else if (char === Char.DoubleQuote || char === Char.SingleQuote) {
      out += '""'
      at = skipString(css, at)
    } else if (css.slice(at, at + URL_OPENING.length).toLowerCase() === URL_OPENING) {
      out += 'url()'
      at = skipUrl(css, at)
    } else {
      out += char
      at += 1
    }
  }
  return out
}

function blockKind(prelude, parent) {
  if (parent === BlockKind.Keyframes) return BlockKind.Frame
  if (KEYFRAMES_AT_RULE.test(prelude)) return BlockKind.Keyframes
  return WRAPPING_AT_RULES.test(prelude) ? BlockKind.Wrapper : BlockKind.Rule
}

function hasNesting(css) {
  const stack = []
  let prelude = ''
  for (const char of css) {
    if (char === Char.OpenBrace) {
      const parent = stack.at(-1)
      const kind = blockKind(prelude.trim().toLowerCase(), parent)
      if (parent === BlockKind.Rule && (kind === BlockKind.Rule || kind === BlockKind.Wrapper)) return true
      stack.push(kind)
      prelude = ''
    } else if (char === Char.CloseBrace) {
      stack.pop()
      prelude = ''
    } else if (char === Char.Semicolon) {
      prelude = ''
    } else {
      prelude += char
    }
  }
  return false
}

export function scanCss(css) {
  const stripped = stripCss(css)
  const findings = RULES.filter(([, pattern]) => pattern.test(stripped)).map(([name]) => name)
  if (hasNesting(stripped)) findings.push('sélecteur imbriqué natif')
  return findings
}

function readCssNames(dir) {
  try {
    return readdirSync(dir).filter((name) => name.endsWith('.css'))
  } catch {
    console.error(`Dossier illisible : ${dir}`)
    return process.exit(1)
  }
}

function main(dir) {
  const names = readCssNames(dir)
  if (names.length === 0) {
    console.error(`aucun fichier CSS dans ${dir} : la page en émet`)
    process.exit(1)
  }
  let failed = false
  for (const name of names) {
    for (const finding of scanCss(readFileSync(join(dir, name), 'utf8'))) {
      console.error(`${name} : ${finding}`)
      failed = true
    }
  }
  if (failed) process.exit(1)
  console.log(`${names.length} fichier(s) CSS sans motif interdit`)
}

if (isMainModule(import.meta.url)) main(firstArgument())
