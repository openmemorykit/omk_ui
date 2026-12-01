import { describe, expect, it } from 'vitest'
import { canConcludeNoPress, ViewPressVerdict, verdictOfViewPress } from '../../../src/client/domain/view-press'
import { Modality } from '../../../src/protocol/intents'

describe('verdictOfViewPress', () => {
  it.each([
    [Modality.Gamepad, true, false, false, ViewPressVerdict.PadPress],
    [Modality.Gamepad, false, true, true, ViewPressVerdict.PadPress],
    [Modality.Gamepad, false, true, false, ViewPressVerdict.NoPress],
    [Modality.Gamepad, false, false, true, ViewPressVerdict.NoPress],
    [Modality.KeyboardMouse, true, true, false, ViewPressVerdict.ToConfirmNextFrame],
    [Modality.KeyboardMouse, false, true, true, ViewPressVerdict.NoPress],
  ])('with %s, just pressed %s, held %s, keyboard last frame %s gives %s', (modality, justPressed, held, keyboardReadingLastFrame, verdict) => {
    expect(verdictOfViewPress({ modality, justPressed, held, keyboardReadingLastFrame })).toBe(verdict)
  })
})

describe('canConcludeNoPress', () => {
  const combinations = [Modality.Gamepad, Modality.KeyboardMouse].flatMap((modality) =>
    [false, true].flatMap((justPressed) => [false, true].flatMap((held) => [false, true].map((keyboardReadingLastFrame) => ({ modality, justPressed, held, keyboardReadingLastFrame })))),
  )

  it.each(combinations)('agrees with verdictOfViewPress for %o', (reading) => {
    if (canConcludeNoPress(reading)) expect(verdictOfViewPress(reading)).toBe(ViewPressVerdict.NoPress)
  })

  it('concludes only when nothing was pressed and no keyboard reading is left to confirm', () => {
    expect(canConcludeNoPress({ justPressed: false, keyboardReadingLastFrame: false })).toBe(true)
    expect(canConcludeNoPress({ justPressed: true, keyboardReadingLastFrame: false })).toBe(false)
    expect(canConcludeNoPress({ justPressed: false, keyboardReadingLastFrame: true })).toBe(false)
    expect(canConcludeNoPress({ justPressed: true, keyboardReadingLastFrame: true })).toBe(false)
  })
})
