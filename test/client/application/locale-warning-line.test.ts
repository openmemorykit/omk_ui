import { describe, expect, it } from 'vitest'
import { localeWarningLine } from '../../../src/client/application/locale-warning-line'
import { CONSOLE_PREFIX } from '../../../src/client/application/limited-console'
import { LocaleWarningKind } from '../../../src/shared/locales/locale-warning'

describe('localeWarningLine', () => {
  it('names the file, the kind and the key', () => {
    expect(localeWarningLine({ file: 'fr.json', kind: LocaleWarningKind.UnknownKey, key: 'ui.title' })).toBe(`${CONSOLE_PREFIX} language file fr.json: ${LocaleWarningKind.UnknownKey}, key ui.title`)
  })

  it('leaves out the key when the warning has none', () => {
    expect(localeWarningLine({ file: 'fr.json', kind: LocaleWarningKind.FileUnreadable })).toBe(`${CONSOLE_PREFIX} language file fr.json: ${LocaleWarningKind.FileUnreadable}`)
  })

  it('strips control characters and colour codes that come from the language file', () => {
    const line = localeWarningLine({ file: 'fr\n^1.json', kind: LocaleWarningKind.UnknownKey, key: 'ui\u202e.^2title' })
    expect(line).not.toMatch(/[\n\u202e]/)
    expect(line).not.toMatch(/\^\d/)
  })
})
