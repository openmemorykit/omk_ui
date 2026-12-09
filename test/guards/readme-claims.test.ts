import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const README = readFileSync('README.md', 'utf8')
const VAGUE_VERIFICATION = /the View and Back behaviour was verified in game|le comportement de View et de Back a été vérifié en jeu/
const SEEN_IN_GAME = ['holding Back right after keyboard use opened the wheel', 'maintenir Back juste après le clavier a ouvert la roue']
const LOGO_CHECK = ['checked once the image is loaded', 'contrôlée une fois l\'image chargée']
const NO_KEYBOARD_WALK = ['Walking with the keyboard is out of scope: there is no plan to add it.', 'La marche au clavier est hors du périmètre : aucun projet ne la prévoit.']
const WALK_BLOCKING_SEEN = ['The blocking of 0.5.1, which blocks every game action and gives the sticks back, was seen in game on 08/12', 'Le blocage de la 0.5.1, qui bloque toutes les actions de jeu et rend les sticks, a été vu en jeu le 08/12']
const CALLS_EXPLAINED = ['28 control natives per frame instead of 148', '28 natives de contrôle par image au lieu de 148']
const MISSING_COMMA = 'la valeur par défaut et monte'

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

  it('says that the blocking of the walk was seen in game, and what the 28 calls are, in both languages', () => {
    WALK_BLOCKING_SEEN.forEach((sentence) => expect(README).toContain(sentence))
    CALLS_EXPLAINED.forEach((sentence) => expect(README).toContain(sentence))
  })

  it('puts a comma before "and upgrades" in the status line in French', () => {
    expect(README).not.toContain(MISSING_COMMA)
  })
})
