import { describe, expect, it } from 'vitest'
import { ViewPressVerdict, verdictOfViewPress } from '../../../src/client/domain/view-press'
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
