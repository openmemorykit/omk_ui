import { afterEach, describe, expect, it } from 'vitest'
import { applyFocus, FocusApplyReason, PUSH_TO_TALK_CONVAR } from '../../../src/client/application/apply-focus'
import { applyTextEntry } from '../../../src/client/application/apply-text-entry'
import { changeModality } from '../../../src/client/application/change-modality'
import { pumpFrame } from '../../../src/client/application/pump-inputs'
import { WALK_CONVAR } from '../../../src/client/application/walk-convar'
import { ControlGroup, PUSH_TO_TALK_CONTROL, PushToTalkPolicy, WalkPolicy } from '../../../src/client/domain/focus-policy'
import { PadControl, primePadSnapshot } from '../../../src/client/domain/pad-snapshot'
import { WALK_OPEN_CONTROLS } from '../../../src/client/domain/walk-controls'
import { Intent, Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { ToPage } from '../../../src/protocol/to-page'
import { INPUT_DEFAULTS } from '../../../src/shared/config/config-schema'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { NEUTRAL_PAD } from '../fakes/controls-fake'
import type { ClientPortsFake } from '../fakes/client-ports-fake'
import { expectKeepInputNeverTurnedOn, linesOf, storeWith, watchedPorts } from './watched-ports'

const NOW = 2000
const SPRINT = { group: ControlGroup.Main, control: 21 }
const MOVE_UP_DOWN = { group: ControlGroup.Main, control: 31 }
const STICKS_ON_MAIN_GROUP = WALK_OPEN_CONTROLS.map((control) => ({ group: ControlGroup.Main, control }))
const PUSH_TO_TALK = { group: ControlGroup.Main, control: PUSH_TO_TALK_CONTROL }
const TWO_FRAMES = 2
const STICK_DIRECTIONS = [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }, { x: 0.9, y: 0.9 }, { x: 0, y: 0 }]
const STICK_DOWN = { x: 0, y: 1 }

afterEach(expectKeepInputNeverTurnedOn)

function padPorts(): ClientPortsFake {
  const ports = watchedPorts(NOW)
  ports.controls.setUsingKeyboard(false)
  return ports
}

const panelsOnPad = (): ReturnType<typeof storeWith> => storeWith({ mode: UiMode.Panels, modality: Modality.Gamepad, pad: primePadSnapshot(NEUTRAL_PAD) })

describe('pumpFrame in walk mode', () => {
  it('walks by default: every control is blocked, the two sticks re-enabled, the convar is read once per frame', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    pumpFrame(ports, store, INPUT_DEFAULTS)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
    expect(ports.controls.enabledThisFrame).toContainEqual(MOVE_UP_DOWN)
    expect(ports.controls.enabledThisFrame).not.toContainEqual(SPRINT)
    expect(ports.controls.disabledThisFrame).not.toContainEqual(MOVE_UP_DOWN)
    expect(ports.controls.pauseMenuSuppressedThisFrame).toBe(true)
    expect(ports.convars.requested.filter((name) => name === WALK_CONVAR)).toHaveLength(TWO_FRAMES)
  })

  it('blocks everything again with the convar off', () => {
    const ports = padPorts()
    ports.convars.set(WALK_CONVAR, WalkPolicy.Off)
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
    expect(ports.controls.enabledThisFrame).toStrictEqual([])
  })

  it('blocks everything again off foot', () => {
    const ports = padPorts()
    ports.game.setSituation({ onFoot: false })
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
    expect(ports.controls.enabledThisFrame).toStrictEqual([])
  })

  it('walks on an unknown convar value, the pump saying nothing about it', () => {
    const ports = padPorts()
    ports.convars.set(WALK_CONVAR, 'sideways')
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.enabledThisFrame).toStrictEqual(STICKS_ON_MAIN_GROUP)
    expect(ports.console.printed).toStrictEqual([])
  })

  it('keeps the voice re-enabled while walking', () => {
    const ports = padPorts()
    ports.convars.set(PUSH_TO_TALK_CONVAR, PushToTalkPolicy.Reenabled)
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.enabledThisFrame).toStrictEqual([...STICKS_ON_MAIN_GROUP, PUSH_TO_TALK])
  })

  it('blocks the voice while walking with the push-to-talk convar at its default', () => {
    const ports = padPorts()
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
    expect(ports.controls.enabledThisFrame).not.toContainEqual(PUSH_TO_TALK)
  })

  it('never selects nor activates anything with the left stick (the Show prompt case of R1)', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    STICK_DIRECTIONS.forEach((stick) => {
      ports.controls.setPad({ ...NEUTRAL_PAD, stick })
      pumpFrame(ports, store, INPUT_DEFAULTS)
      ports.controls.endFrame()
    })
    expect(ports.nui.sentOfType(ToPage.Intent)).toStrictEqual([])
    expect(ports.nui.sentOfType(ToPage.Stick)).toStrictEqual([])
  })

  it('navigates with the directional pad while walking', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    ports.controls.setPad({ ...NEUTRAL_PAD, held: new Set([PadControl.FrontendDown]) })
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.nui.sentOfType(ToPage.Intent).map((message) => message.intent)).toStrictEqual([Intent.Down])
  })

  it('produces no direction when a text entry opens with the stick held', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    ports.controls.setPad({ ...NEUTRAL_PAD, stick: STICK_DOWN })
    pumpFrame(ports, store, INPUT_DEFAULTS)
    applyTextEntry(ports, store, true)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
    expect(ports.nui.sentOfType(ToPage.Intent)).toStrictEqual([])
  })
})

describe('walking told to the page and traced', () => {
  it('tells the page once when walking starts and once when it stops, with a trace line each time', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    pumpFrame(ports, store, INPUT_DEFAULTS)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    applyTextEntry(ports, store, true)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.nui.sentOfType(ToPage.Modality)).toStrictEqual([
      { type: ToPage.Modality, modality: Modality.Gamepad, walking: true },
      { type: ToPage.Modality, modality: Modality.Gamepad, walking: false },
    ])
    expect(linesOf(store, ReportKind.ModalityChanged).map((line) => line.data)).toStrictEqual([
      { modality: Modality.Gamepad, walking: true },
      { modality: Modality.Gamepad, walking: false },
    ])
    expect(store.read().walking).toBe(false)
  })

  it('sends a single modality message when the keyboard takes over a walk', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    pumpFrame(ports, store, INPUT_DEFAULTS)
    ports.controls.setUsingKeyboard(true)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.nui.sentOfType(ToPage.Modality).at(-1)).toStrictEqual({ type: ToPage.Modality, modality: Modality.KeyboardMouse, walking: false })
    expect(ports.nui.sentOfType(ToPage.Modality)).toHaveLength(TWO_FRAMES)
  })

  it('says it walks when a pad takes over on foot in Panels', () => {
    const ports = watchedPorts(NOW)
    const store = storeWith({ mode: UiMode.Panels })
    changeModality(ports, store, Modality.Gamepad)
    expect(ports.nui.sentOfType(ToPage.Modality)).toStrictEqual([{ type: ToPage.Modality, modality: Modality.Gamepad, walking: true }])
    expect(store.read().walking).toBe(true)
  })

  it('writes walking in the FocusApplied line, so a trace tells a walk from a frozen panel', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    applyFocus(ports, store, FocusApplyReason.ModeChanged)
    ports.game.setSituation({ onFoot: false })
    applyFocus(ports, store, FocusApplyReason.ModeChanged)
    expect(linesOf(store, ReportKind.FocusApplied).map((line) => line.data)).toStrictEqual([
      { focus: true, cursor: false, keepInput: false, reason: FocusApplyReason.ModeChanged, walking: true },
      { focus: true, cursor: false, keepInput: false, reason: FocusApplyReason.ModeChanged, walking: false },
    ])
  })
})

describe('unknown walk convar value', () => {
  it('walks and says so in one line when the focus is applied, once for the life of the kit', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    ports.convars.set(WALK_CONVAR, 'sideways')
    applyFocus(ports, store, FocusApplyReason.ModeChanged)
    applyFocus(ports, store, FocusApplyReason.ModalityChanged)
    expect(ports.console.printed).toHaveLength(1)
    expect(ports.console.printed[0]).toContain(WALK_CONVAR)
    expect(ports.console.printed[0]).toContain('sideways')
  })
})
