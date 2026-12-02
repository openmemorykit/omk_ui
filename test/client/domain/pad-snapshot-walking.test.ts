import { describe, expect, it } from 'vitest'
import { Intent, IntentPhase } from '../../../src/protocol/intents'
import { PadControl } from '../../../src/client/domain/pad-snapshot'
import { GAMEPAD_CLOSED, GAMEPAD_WALKING, pad, reading, run } from './pad-helpers'

const FULL_DOWN = { x: 0, y: 1 }
const FULL_RIGHT = { x: 1, y: 0 }
const FULL_UP_LEFT = { x: -1, y: -1 }
const RESTING = { x: 0, y: 0 }

describe('comparePadSnapshot in walk mode', () => {
  it('does not navigate with the left stick, whatever the direction', () => {
    const result = run(GAMEPAD_WALKING, [reading([], FULL_DOWN), reading([], FULL_RIGHT), reading([], FULL_UP_LEFT), reading([], RESTING)])
    expect(result.intents).toStrictEqual([])
    expect(result.sticks.every((stick) => stick === null)).toBe(true)
  })

  it('navigates with the directional pad', () => {
    const result = run(GAMEPAD_WALKING, [reading([PadControl.FrontendDown]), reading([]), reading([PadControl.FrontendRight]), reading([])])
    expect(result.intents).toStrictEqual([
      pad(Intent.Down, IntentPhase.Press),
      pad(Intent.Down, IntentPhase.Release),
      pad(Intent.Right, IntentPhase.Press),
      pad(Intent.Right, IntentPhase.Release),
    ])
  })

  it('keeps the buttons while walking', () => {
    const result = run(GAMEPAD_WALKING, [reading([PadControl.FrontendAccept], FULL_DOWN), reading([], FULL_DOWN)])
    expect(result.intents).toStrictEqual([pad(Intent.Confirm, IntentPhase.Press), pad(Intent.Confirm, IntentPhase.Release)])
  })

  it('produces no direction when walking ends with the stick held, until the stick comes back', () => {
    const walked = run(GAMEPAD_WALKING, [reading([], FULL_DOWN), reading([], FULL_DOWN)])
    const afterwards = run(GAMEPAD_CLOSED, [reading([], FULL_DOWN), reading([], FULL_DOWN)], walked.state)
    expect(afterwards.intents).toStrictEqual([])
    const released = run(GAMEPAD_CLOSED, [reading([], RESTING), reading([], FULL_DOWN)], afterwards.state)
    expect(released.intents).toStrictEqual([pad(Intent.Down, IntentPhase.Press)])
  })

  it('releases a stick direction when walking starts with the stick held, and sends no new one', () => {
    const navigating = run(GAMEPAD_CLOSED, [reading([], FULL_DOWN)])
    expect(navigating.intents).toStrictEqual([pad(Intent.Down, IntentPhase.Press)])
    const walking = run(GAMEPAD_WALKING, [reading([], FULL_DOWN), reading([], FULL_RIGHT)], navigating.state)
    expect(walking.intents).toStrictEqual([pad(Intent.Down, IntentPhase.Release)])
  })
})
