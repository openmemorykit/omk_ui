import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAGE_KEY_PREFIXES } from '../../../src/client/infrastructure/locales'
import english from '../../../omk_ui/locales/en.json'
import french from '../../../omk_ui/locales/fr.json'

const PAGE_FOLDER = 'src/page'
const LOG_PREFIX = 'log.'
const TRANSLATED_LITERAL = /\btranslate\(\s*[`'"]([^`'"$]+)/g
const FIRST_GROUP = 1

const readsFromPage = (key: string): boolean => PAGE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))

function pageFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    return entry.isDirectory() ? pageFiles(path) : /\.(ts|vue)$/.test(entry.name) ? [path] : []
  })
}

function literalKeysTranslatedByPage(): readonly string[] {
  return pageFiles(PAGE_FOLDER).flatMap((path) => [...readFileSync(path, 'utf8').matchAll(TRANSLATED_LITERAL)].map((match) => match[FIRST_GROUP] ?? ''))
}

describe('the key prefixes the client sends to the page', () => {
  it('cover every key the page translates by a literal', () => {
    const keys = literalKeysTranslatedByPage()
    expect(keys.length).toBeGreaterThan(0)
    expect(keys.filter((key) => !readsFromPage(key))).toStrictEqual([])
  })

  it.each([['en', english], ['fr', french]])('cover every key of the %s file except the log lines, which the page never reads', (_language, messages) => {
    const unreachable = Object.keys(messages).filter((key) => !key.startsWith(LOG_PREFIX) && !readsFromPage(key))
    expect(unreachable).toStrictEqual([])
  })
})
