import { describe, expect, it } from 'vitest'
import { Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { ALWAYS_BLOCKED_CONTROLS, ControlGroup, decideFocus, PUSH_TO_TALK_CONTROL, PushToTalkPolicy, WalkPolicy, type FocusContext } from '../../../src/client/domain/focus-policy'
import { WALK_OPEN_CONTROLS } from '../../../src/client/domain/walk-controls'
import { WALKING } from './walk-helpers'

const DECISION_WITH_WALKING_OFF = (context: FocusContext): ReturnType<typeof decideFocus> => decideFocus({ ...context, walk: WalkPolicy.Off })
const PAUSE_AND_ESCAPE_ON_BOTH_GROUPS = ALWAYS_BLOCKED_CONTROLS.flatMap((control) => [ControlGroup.Main, ControlGroup.Frontend].map((group) => ({ group, control })))
const STICKS_ON_MAIN_GROUP = WALK_OPEN_CONTROLS.map((control) => ({ group: ControlGroup.Main, control }))
const PUSH_TO_TALK_ON_MAIN_GROUP = { group: ControlGroup.Main, control: PUSH_TO_TALK_CONTROL }

describe('decideFocus in walk mode', () => {
  it('blocks every control, then re-enables the two sticks on group 0, on a gamepad, in Panels, on foot, with walking on', () => {
    expect(decideFocus(WALKING)).toStrictEqual({ focus: true, cursor: false, keepInput: false, disableAllControls: true, blocked: PAUSE_AND_ESCAPE_ON_BOTH_GROUPS, enabled: STICKS_ON_MAIN_GROUP, suppressPauseMenu: true, walking: true })
  })

  it('blocks only the pause and escape controls one by one, on both groups', () => {
    expect(decideFocus(WALKING).blocked).toStrictEqual(PAUSE_AND_ESCAPE_ON_BOTH_GROUPS)
  })

  it('blocks each control once per group', () => {
    const keys = decideFocus(WALKING).blocked.map(({ group, control }) => `${group}:${control}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('keeps the voice re-enabled, after the sticks, when the push-to-talk convar says so', () => {
    expect(decideFocus({ ...WALKING, pushToTalk: PushToTalkPolicy.Reenabled }).enabled).toStrictEqual([...STICKS_ON_MAIN_GROUP, PUSH_TO_TALK_ON_MAIN_GROUP])
  })

  it('blocks the voice while walking when the push-to-talk convar says blocked', () => {
    expect(decideFocus({ ...WALKING, pushToTalk: PushToTalkPolicy.Blocked }).enabled).not.toContainEqual(PUSH_TO_TALK_ON_MAIN_GROUP)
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
  ])('keeps the decision of a panel that is not walking %s', (_situation, change) => {
    const context = { ...WALKING, ...change }
    expect(decideFocus(context)).toStrictEqual(DECISION_WITH_WALKING_OFF(context))
  })

  it('blocks everything on a gamepad off foot and says it is not walking', () => {
    expect(decideFocus({ ...WALKING, onFoot: false })).toMatchObject({ disableAllControls: true, walking: false })
  })

  it('does nothing when idle, walking on or not', () => {
    expect(decideFocus({ ...WALKING, mode: UiMode.Idle })).toStrictEqual(DECISION_WITH_WALKING_OFF({ ...WALKING, mode: UiMode.Idle }))
  })
})
