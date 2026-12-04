import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const README = readFileSync('README.md', 'utf8')
const VAGUE_VERIFICATION = /the View and Back behaviour was verified in game|le comportement de View et de Back a été vérifié en jeu/
const SEEN_IN_GAME = ['holding Back right after keyboard use opened the wheel', 'maintenir Back juste après le clavier a ouvert la roue']
const LOGO_CHECK = ['checked once the image is loaded', 'contrôlée une fois l\'image chargée']
const NO_KEYBOARD_WALK = ['Walking with the keyboard is a closed subject: there is no plan to add it.', 'La marche au clavier est un sujet fermé : aucun projet ne la prévoit.']

describe('the README', () => {
  it('says what was seen in game for View and Back, not that it was verified', () => {
    expect(README).not.toMatch(VAGUE_VERIFICATION)
    SEEN_IN_GAME.forEach((sentence) => expect(README).toContain(sentence))
  })

  it('says that the size of the logo is checked after it is loaded, in both languages', () => {
    LOGO_CHECK.forEach((sentence) => expect(README).toContain(sentence))
  })

  it('says that the panel stays still with the keyboard and that no walking is planned there, in both languages', () => {
    NO_KEYBOARD_WALK.forEach((sentence) => expect(README).toContain(sentence))
  })
})
