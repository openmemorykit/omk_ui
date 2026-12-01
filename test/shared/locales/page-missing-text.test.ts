import { describe, expect, it } from 'vitest'
import english from '../../../omk_ui/locales/en.json'
import french from '../../../omk_ui/locales/fr.json'

const PAGE_MISSING = 'log.debug.pageMissing'
const languages = [
  { name: 'en', messages: english as Readonly<Record<string, string>>, notReadyAlone: /not ready yet/, frozen: /frozen/ },
  { name: 'fr', messages: french as Readonly<Record<string, string>>, notReadyAlone: /pas encore prête/, frozen: /gelée/ },
]

describe('the debug line for a page that did not answer', () => {
  it.each(languages)('does not blame a page that is still loading alone ($name)', ({ messages, notReadyAlone }) => {
    expect(messages[PAGE_MISSING]).not.toMatch(notReadyAlone)
  })

  it.each(languages)('also names a frozen page ($name)', ({ messages, frozen }) => {
    expect(messages[PAGE_MISSING]).toMatch(frozen)
  })
})
