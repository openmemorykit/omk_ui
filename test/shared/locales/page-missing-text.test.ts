import { describe, expect, it } from 'vitest'
import english from '../../../omk_ui/locales/en.json'
import french from '../../../omk_ui/locales/fr.json'

const PAGE_MISSING = 'log.debug.pageMissing'
const messages: Readonly<Record<string, Readonly<Record<string, string>>>> = { en: english, fr: french }
const ONLY_NOT_READY: Readonly<Record<string, RegExp>> = { en: /not ready yet/, fr: /pas encore prête/ }
const FROZEN: Readonly<Record<string, RegExp>> = { en: /frozen/, fr: /gelée/ }

describe('the debug line for a page that did not answer', () => {
  it.each(['en', 'fr'])('does not blame a page that is still loading alone (%s)', (language) => {
    expect(messages[language][PAGE_MISSING]).not.toMatch(ONLY_NOT_READY[language])
  })

  it.each(['en', 'fr'])('also names a frozen page (%s)', (language) => {
    expect(messages[language][PAGE_MISSING]).toMatch(FROZEN[language])
  })
})
