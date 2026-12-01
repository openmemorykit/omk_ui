import { describe, expect, it } from 'vitest'
import { Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { ALWAYS_BLOCKED_CONTROLS, ControlGroup, decideFocus, PUSH_TO_TALK_CONTROL, PushToTalkPolicy, WalkPolicy, type FocusContext } from '../../../src/client/domain/focus-policy'

const WALKING: FocusContext = {
  mode: UiMode.Panels,
  modality: Modality.Gamepad,
  paused: false,
  awaitingEscapeRelease: false,
  releaseGuardControls: [],
  textEntryActive: false,
  pushToTalk: PushToTalkPolicy.Blocked,
  walk: WalkPolicy.On,
  onFoot: true,
}

const MILESTONE_5 = (context: FocusContext): ReturnType<typeof decideFocus> => decideFocus({ ...context, walk: WalkPolicy.Off })

describe('decideFocus in walk mode', () => {
  it('leaves the controls enabled on a gamepad, in Panels, on foot, with walking on', () => {
    expect(decideFocus(WALKING)).toMatchObject({ focus: true, cursor: false, keepInput: false, disableAllControls: false, enabled: [], suppressPauseMenu: true })
  })

  it('still blocks the pause and escape controls on both groups', () => {
    const blocked = decideFocus(WALKING).blocked
    const expected = ALWAYS_BLOCKED_CONTROLS.flatMap((control) => [ControlGroup.Main, ControlGroup.Frontend].map((group) => ({ group, control })))
    expect(blocked).toStrictEqual(expect.arrayContaining(expected))
  })

  it('blocks each control once per group', () => {
    const keys = decideFocus(WALKING).blocked.map(({ group, control }) => `${group}:${control}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('keeps the voice re-enabled when the push-to-talk convar says so', () => {
    expect(decideFocus({ ...WALKING, pushToTalk: PushToTalkPolicy.Reenabled }).enabled).toStrictEqual([{ group: ControlGroup.Main, control: PUSH_TO_TALK_CONTROL }])
  })

  it.each<[string, Partial<FocusContext>]>([
    ['on keyboard and mouse', { modality: Modality.KeyboardMouse }],
    ['with walking off', { walk: WalkPolicy.Off }],
    ['off foot (vehicle, water, fall, parachute, ragdoll, death)', { onFoot: false }],
    ['in the radial', { mode: UiMode.Radial }],
    ['while waiting', { mode: UiMode.Waiting }],
    ['with a text entry open', { textEntryActive: true }],
    ['while paused', { paused: true }],
    ['while awaiting the escape release', { awaitingEscapeRelease: true }],
  ])('keeps the milestone 5 decision %s', (_situation, change) => {
    const context = { ...WALKING, ...change }
    expect(decideFocus(context)).toStrictEqual(MILESTONE_5(context))
  })

  it('blocks everything on a gamepad off foot, as in milestone 5', () => {
    expect(decideFocus({ ...WALKING, onFoot: false }).disableAllControls).toBe(true)
  })

  it('does nothing when idle, walking on or not', () => {
    expect(decideFocus({ ...WALKING, mode: UiMode.Idle })).toStrictEqual(MILESTONE_5({ ...WALKING, mode: UiMode.Idle }))
  })
})
