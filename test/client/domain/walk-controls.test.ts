import { describe, expect, it } from 'vitest'
import { ALWAYS_BLOCKED_CONTROLS, ControlGroup, decideFocus } from '../../../src/client/domain/focus-policy'
import { PadControl } from '../../../src/client/domain/pad-snapshot'
import { PadButton, PAD_BUTTON_GAME_CONTROLS, WALK_OPEN_CONTROLS, WALK_TABLED_CONTROLS } from '../../../src/client/domain/walk-controls'
import { WALKING } from './walk-helpers'

const MOVE_LEFT_RIGHT = 30
const MOVE_UP_DOWN = 31
const LOOK_LEFT_RIGHT = 1
const LOOK_UP_DOWN = 2
const WALK_AND_CAMERA_CONTROLS = [MOVE_LEFT_RIGHT, MOVE_UP_DOWN, LOOK_LEFT_RIGHT, LOOK_UP_DOWN]
const LOOK_CONTROLS_FROM_THE_PLAN = Object.values({ lookLeftRight: 1, lookUpDown: 2, lookUpOnly: 3, lookDownOnly: 4, lookLeftOnly: 5, lookRightOnly: 6 })
const MOVE_CONTROLS_FROM_THE_PLAN = Object.values({ moveLeftRight: 30, moveUpDown: 31, moveUpOnly: 32, moveDownOnly: 33, moveLeftOnly: 34, moveRightOnly: 35 })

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
const enabledOnGroup = (group: ControlGroup): readonly number[] => decideFocus(WALKING).enabled.filter((reference) => reference.group === group).map((reference) => reference.control)

describe('PAD_BUTTON_GAME_CONTROLS', () => {
  it('gives every control the pad snapshot reads to exactly one physical button', () => {
    const rowsReading = (control: PadControl): readonly PadButton[] => Object.values(PadButton).filter((button) => PAD_BUTTON_GAME_CONTROLS[button].readAs.includes(control))
    expect(Object.values(PadControl).map((control) => [control, rowsReading(control).length])).toStrictEqual(Object.values(PadControl).map((control) => [control, 1]))
  })

  it('blocks every control of every button on group 0: all controls disabled, none of the table re-enabled', () => {
    const enabled = new Set(decideFocus(WALKING).enabled.map((reference) => reference.control))
    const reopened = Object.values(PadButton).flatMap((button) => PAD_BUTTON_GAME_CONTROLS[button].blocks.filter((control) => enabled.has(control)).map((control) => [button, control]))
    expect(decideFocus(WALKING).disableAllControls).toBe(true)
    expect(reopened).toStrictEqual([])
  })

  it('blocks on group 2 only the pause and escape controls, as in milestone 5', () => {
    expect(blockedOnGroup(ControlGroup.Frontend)).toStrictEqual(ALWAYS_BLOCKED_CONTROLS)
  })

  it('blocks on each button the controls the pad snapshot reads on it, the stick axes aside', () => {
    const unblockedReads = Object.values(PadButton).filter((button) => button !== PadButton.LeftStick).flatMap((button) => PAD_BUTTON_GAME_CONTROLS[button].readAs.filter((control) => !PAD_BUTTON_GAME_CONTROLS[button].blocks.includes(control)))
    expect(unblockedReads).toStrictEqual([])
  })

  it('never blocks walking or the camera: they are re-enabled on group 0', () => {
    const tabled = Object.values(PadButton).flatMap((button) => PAD_BUTTON_GAME_CONTROLS[button].blocks)
    expect(tabled.filter((control) => WALK_AND_CAMERA_CONTROLS.includes(control))).toStrictEqual([])
    expect(decideFocus(WALKING).blocked.filter((reference) => WALK_AND_CAMERA_CONTROLS.includes(reference.control))).toStrictEqual([])
    expect(enabledOnGroup(ControlGroup.Main)).toStrictEqual(expect.arrayContaining(WALK_AND_CAMERA_CONTROLS))
  })

  it('lets the left stick through: its row blocks nothing', () => {
    expect(PAD_BUTTON_GAME_CONTROLS[PadButton.LeftStick]).toStrictEqual({ readAs: [PadControl.FrontendAxisX, PadControl.FrontendAxisY], blocks: [] })
  })

  it.each(MINIMUM_FROM_THE_PLAN)('keeps the controls the plan names for %s', (button, controls) => {
    expect(PAD_BUTTON_GAME_CONTROLS[button].blocks).toStrictEqual(expect.arrayContaining([...controls]))
  })

  it('lists each control once per button', () => {
    const repeated = Object.values(PadButton).filter((button) => new Set(PAD_BUTTON_GAME_CONTROLS[button].blocks).size !== PAD_BUTTON_GAME_CONTROLS[button].blocks.length)
    expect(repeated).toStrictEqual([])
  })
})

describe('WALK_OPEN_CONTROLS', () => {
  it('re-enables at least the look controls 1 to 6 and the move controls 30 to 35 the plan names', () => {
    expect(WALK_OPEN_CONTROLS).toStrictEqual(expect.arrayContaining([...LOOK_CONTROLS_FROM_THE_PLAN, ...MOVE_CONTROLS_FROM_THE_PLAN]))
  })

  it('re-enables no control of the per-button table', () => {
    expect(WALK_OPEN_CONTROLS.filter((control) => WALK_TABLED_CONTROLS.includes(control))).toStrictEqual([])
  })

  it('re-enables neither the pause nor the escape controls', () => {
    expect(WALK_OPEN_CONTROLS.filter((control) => ALWAYS_BLOCKED_CONTROLS.includes(control))).toStrictEqual([])
  })

  it('lists each control once', () => {
    expect(new Set(WALK_OPEN_CONTROLS).size).toBe(WALK_OPEN_CONTROLS.length)
  })

  it('re-enables them on group 0 only', () => {
    expect(enabledOnGroup(ControlGroup.Frontend)).toStrictEqual([])
  })
})
