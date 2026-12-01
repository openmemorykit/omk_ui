import { describe, expect, it } from 'vitest'
import { PAGE_KEY_PREFIXES } from '../../../src/client/infrastructure/locales'
import english from '../../../omk_ui/locales/en.json'
import french from '../../../omk_ui/locales/fr.json'

const LOG_PREFIX = 'log.'

const readsFromPage = (key: string): boolean => PAGE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))

describe('the key prefixes the client sends to the page', () => {
  it.each([['en', english], ['fr', french]])('each name at least one key of the %s file, so that none is left over', (_language, messages) => {
    const unused = PAGE_KEY_PREFIXES.filter((prefix) => !Object.keys(messages).some((key) => key.startsWith(prefix)))
    expect(unused).toStrictEqual([])
  })

  it.each([['en', english], ['fr', french]])('cover every key of the %s file except the log lines, which the page never reads', (_language, messages) => {
    const unreachable = Object.keys(messages).filter((key) => !key.startsWith(LOG_PREFIX) && !readsFromPage(key))
    expect(unreachable).toStrictEqual([])
  })
})
