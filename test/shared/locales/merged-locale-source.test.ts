import { describe, expect, it } from 'vitest'
import { LocaleWarningKind, type LocaleWarning } from '../../../src/shared/locales/locale-warning'
import { createMergedLocaleSource } from '../../../src/shared/locales/merged-locale-source'

const LOWERCASE_A = 97
const ENGLISH_PATH = 'locales/en.json'
const FIRST_KEY = 'ui.first'
const SECOND_KEY = 'ui.second'
const ENGLISH = { 'ui.close': 'Close', 'log.line': 'Line {text}', 'keybind.radial': 'Radial' }

function readerOf(reads: string[], files: Readonly<Record<string, unknown>>): (path: string) => string | null {
  return (path) => {
    reads.push(path)
    const content = Object.getOwnPropertyDescriptor(files, path)?.value as unknown
    return content === undefined ? null : JSON.stringify(content)
  }
}

describe('createMergedLocaleSource', () => {
  it('reads the files of a language once and serves the cache afterwards', () => {
    const reads: string[] = []
    const source = createMergedLocaleSource({ readFile: readerOf(reads, { 'locales/en.json': ENGLISH }), onWarning: () => undefined })
    const first = source.read('en')
    const readsAfterFirst = reads.length
    expect(source.read('en')).toBe(first)
    expect(reads.length).toBe(readsAfterFirst)
  })

  it('sends each warning once, when the language is first merged', () => {
    const warnings: LocaleWarning[] = []
    const source = createMergedLocaleSource({ readFile: readerOf([], { 'locales/en.json': ENGLISH }), onWarning: (warning) => warnings.push(warning) })
    source.read('de')
    source.read('de')
    expect(warnings.map((warning) => warning.kind)).toEqual([LocaleWarningKind.LanguageUnavailable])
  })

  it('serves the same bundle for every invalid name', () => {
    const source = createMergedLocaleSource({ readFile: readerOf([], { 'locales/en.json': ENGLISH }), onWarning: () => undefined })
    expect(source.read('../x')).toBe(source.read('Y'))
  })

  it('returns null when the English file is unreadable', () => {
    expect(createMergedLocaleSource({ readFile: () => null, onWarning: () => undefined }).read('en')).toBeNull()
  })

  it('drops the keys the caller does not want, and the warnings about them', () => {
    const warnings: LocaleWarning[] = []
    const files = { 'locales/en.json': ENGLISH, 'locales/overrides/en.json': { 'log.nothing': 'x', 'ui.nothing': 'x' } }
    const source = createMergedLocaleSource({ readFile: readerOf([], files), onWarning: (warning) => warnings.push(warning), includesKey: (key) => !key.startsWith('log.') })
    expect(source.read('en')?.messages).toEqual({ 'ui.close': 'Close', 'keybind.radial': 'Radial' })
    expect(warnings.map((warning) => warning.key)).toEqual(['ui.nothing'])
  })

  it('never throws, even when the warning handler does', () => {
    const source = createMergedLocaleSource({ readFile: readerOf([], { 'locales/en.json': ENGLISH }), onWarning: () => { throw new Error('boom') } })
    expect(source.read('de')?.language).toBe('en')
  })

  it('never throws when the file reader does', () => {
    const source = createMergedLocaleSource({ readFile: () => { throw new Error('boom') }, onWarning: () => undefined })
    expect(source.read('en')).toBeNull()
  })

  it('keeps its cache bounded', () => {
    const reads: string[] = []
    const source = createMergedLocaleSource({ readFile: readerOf(reads, { 'locales/en.json': ENGLISH }), onWarning: () => undefined })
    const names = Array.from({ length: 17 }, (_item, index) => `a${String.fromCharCode(LOWERCASE_A + index)}`)
    names.forEach((name) => source.read(name))
    const readsBefore = reads.length
    source.read(names[0] as string)
    expect(reads.length).toBeGreaterThan(readsBefore)
  })

  it('hands the failure of the file reader to onFailure', () => {
    const failures: unknown[] = []
    const failure = new Error('boom')
    const source = createMergedLocaleSource({
      readFile: () => { throw failure },
      onWarning: () => undefined,
      onFailure: (_operation, thrown) => failures.push(thrown),
    })
    expect(source.read('en')).toBeNull()
    expect(failures).toStrictEqual([failure])
  })

  it('does not cache a failure, so the next read tries again', () => {
    let calls = 0
    const reader = (path: string): string | null => {
      calls += 1
      if (calls === 1) throw new Error('boom')
      return path === ENGLISH_PATH ? JSON.stringify(ENGLISH) : null
    }
    const source = createMergedLocaleSource({ readFile: reader, onWarning: () => undefined, onFailure: () => undefined })
    expect(source.read('en')).toBeNull()
    expect(source.read('en')?.language).toBe('en')
  })

  it('still sends the warnings that follow one the handler failed on, and hands the failure to onFailure', () => {
    const delivered: LocaleWarning[] = []
    const failures: unknown[] = []
    const files = { 'locales/en.json': ENGLISH, 'locales/overrides/en.json': { [FIRST_KEY]: 'x', [SECOND_KEY]: 'x' } }
    const source = createMergedLocaleSource({
      readFile: readerOf([], files),
      onWarning: (warning) => {
        if (warning.key === FIRST_KEY) throw new Error('boom')
        delivered.push(warning)
      },
      onFailure: (_operation, thrown) => failures.push(thrown),
    })
    source.read('en')
    expect(delivered.map((warning) => warning.key)).toStrictEqual([SECOND_KEY])
    expect(failures).toHaveLength(1)
  })
})
