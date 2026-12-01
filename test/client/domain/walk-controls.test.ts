import { describe, expect, it } from 'vitest'
import { Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { ControlGroup, decideFocus, PushToTalkPolicy, WalkPolicy, type FocusContext } from '../../../src/client/domain/focus-policy'
import { PadControl } from '../../../src/client/domain/pad-snapshot'
import { PadButton, WALK_BLOCKED_CONTROLS } from '../../../src/client/domain/walk-controls'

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

const MOVE_LEFT_RIGHT = 30
const MOVE_UP_DOWN = 31
const LOOK_LEFT_RIGHT = 1
const LOOK_UP_DOWN = 2
const WALK_AND_CAMERA_CONTROLS = [MOVE_LEFT_RIGHT, MOVE_UP_DOWN, LOOK_LEFT_RIGHT, LOOK_UP_DOWN]

const INPUT_SPRINT = 21
const INPUT_RELOAD = 45
const INPUT_MELEE_ATTACK_LIGHT = 140
const INPUT_JUMP = 22
const INPUT_ENTER = 23
const INPUT_PHONE = 27
const INPUT_MULTIPLAYER_INFO = 20
const INPUT_DETONATE = 47
const INPUT_CONTEXT = 51
const INPUT_PICKUP = 38
const INPUT_SELECT_WEAPON = 37
const INPUT_COVER = 44
const INPUT_AIM = 25
const INPUT_ATTACK = 24
const INPUT_DUCK = 36
const INPUT_LOOK_BEHIND = 26
const INPUT_NEXT_CAMERA = 0

const MINIMUM_FROM_THE_PLAN: readonly (readonly [PadButton, readonly number[]])[] = [
  [PadButton.A, [INPUT_SPRINT]],
  [PadButton.B, [INPUT_RELOAD, INPUT_MELEE_ATTACK_LIGHT]],
  [PadButton.X, [INPUT_JUMP]],
  [PadButton.Y, [INPUT_ENTER]],
  [PadButton.DpadUp, [INPUT_PHONE]],
  [PadButton.DpadDown, [INPUT_MULTIPLAYER_INFO]],
  [PadButton.DpadLeft, [INPUT_DETONATE]],
  [PadButton.DpadRight, [INPUT_CONTEXT]],
  [PadButton.Lb, [INPUT_PICKUP, INPUT_SELECT_WEAPON]],
  [PadButton.Rb, [INPUT_COVER]],
  [PadButton.Lt, [INPUT_AIM]],
  [PadButton.Rt, [INPUT_ATTACK]],
  [PadButton.L3, [INPUT_DUCK]],
  [PadButton.R3, [INPUT_LOOK_BEHIND]],
  [PadButton.View, [INPUT_NEXT_CAMERA]],
]

const blockedOnGroup = (group: ControlGroup): readonly number[] => decideFocus(WALKING).blocked.filter((reference) => reference.group === group).map((reference) => reference.control)

describe('WALK_BLOCKED_CONTROLS', () => {
  it('gives every control the pad snapshot reads to exactly one physical button', () => {
    const rowsReading = (control: PadControl): readonly PadButton[] => Object.values(PadButton).filter((button) => WALK_BLOCKED_CONTROLS[button].readAs.includes(control))
    expect(Object.values(PadControl).map((control) => [control, rowsReading(control).length])).toStrictEqual(Object.values(PadControl).map((control) => [control, 1]))
  })

  it.each([ControlGroup.Main, ControlGroup.Frontend])('blocks every control of every button on group %s in walk mode', (group) => {
    const blocked = new Set(blockedOnGroup(group))
    const missing = Object.values(PadButton).flatMap((button) => WALK_BLOCKED_CONTROLS[button].blocks.filter((control) => !blocked.has(control)).map((control) => [button, control]))
    expect(missing).toStrictEqual([])
  })

  it('never blocks walking or the camera', () => {
    const tabled = Object.values(PadButton).flatMap((button) => WALK_BLOCKED_CONTROLS[button].blocks)
    expect(tabled.filter((control) => WALK_AND_CAMERA_CONTROLS.includes(control))).toStrictEqual([])
    expect(decideFocus(WALKING).blocked.filter((reference) => WALK_AND_CAMERA_CONTROLS.includes(reference.control))).toStrictEqual([])
  })

  it('lets the left stick through: its row blocks nothing', () => {
    expect(WALK_BLOCKED_CONTROLS[PadButton.LeftStick]).toStrictEqual({ readAs: [PadControl.FrontendAxisX, PadControl.FrontendAxisY], blocks: [] })
  })

  it.each(MINIMUM_FROM_THE_PLAN)('keeps the controls the plan names for %s', (button, controls) => {
    expect(WALK_BLOCKED_CONTROLS[button].blocks).toStrictEqual(expect.arrayContaining([...controls]))
  })

  it('lists each control once per button', () => {
    const repeated = Object.values(PadButton).filter((button) => new Set(WALK_BLOCKED_CONTROLS[button].blocks).size !== WALK_BLOCKED_CONTROLS[button].blocks.length)
    expect(repeated).toStrictEqual([])
  })
})
