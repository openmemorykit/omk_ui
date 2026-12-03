import { describe, expect, it } from 'vitest'
import english from '../../../omk_ui/locales/en.json'
import french from '../../../omk_ui/locales/fr.json'

const PAGE_MISSING = 'log.debug.pageMissing'
const languages = [
  { name: 'en', messages: english as Readonly<Record<string, string>>, oldWording: /not ready yet/, frozen: /frozen/ },
  { name: 'fr', messages: french as Readonly<Record<string, string>>, oldWording: /pas encore prête/, frozen: /gelée/ },
]

describe('the debug line for a page that did not answer', () => {
  it.each(languages)('no longer says the page is not ready yet ($name)', ({ messages, oldWording }) => {
    expect(messages[PAGE_MISSING]).not.toMatch(oldWording)
  })

  it.each(languages)('also names a frozen page ($name)', ({ messages, frozen }) => {
    expect(messages[PAGE_MISSING]).toMatch(frozen)
  })
})
