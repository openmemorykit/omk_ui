import { afterEach, describe, expect, it } from 'vitest'
import { FRAME_STEP_FAILED_LINE, FrameStep } from '../../../src/client/application/guarded-frame-step'
import { pumpFrame } from '../../../src/client/application/pump-inputs'
import { PUSH_TO_TALK_CONVAR } from '../../../src/client/application/apply-focus'
import type { ControlsPort } from '../../../src/client/application/ports'
import { ALWAYS_BLOCKED_CONTROLS, ControlGroup, PushToTalkPolicy } from '../../../src/client/domain/focus-policy'
import { GesturePhase, HELD_UNTIL_RELEASE } from '../../../src/client/domain/open-gesture'
import { WALK_OPEN_CONTROLS } from '../../../src/client/domain/walk-controls'
import { PadControl, primePadSnapshot } from '../../../src/client/domain/pad-snapshot'
import { InputSource, Intent, IntentPhase, Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { ToPage } from '../../../src/protocol/to-page'
import { INPUT_DEFAULTS } from '../../../src/shared/config/config-schema'
import { GuardedControl, VIEW_CONTROL } from '../../../src/client/domain/release-guard'
import { NEUTRAL_PAD } from '../fakes/controls-fake'
import type { ClientPortsFake } from '../fakes/client-ports-fake'
import { expectKeepInputNeverTurnedOn, storeWith, watchedPorts } from './watched-ports'

const NOW = 2000
const LATER = 50
const AIM = { x: 0.8, y: -0.5 }
const BLOCKING_METHODS: ReadonlySet<keyof ControlsPort> = new Set<keyof ControlsPort>(['disableAll', 'disable', 'enable', 'suppressPauseMenu'])
const BOTH_GROUPS = 2
const WALKING_BLOCKING_CALLS = 1 + ALWAYS_BLOCKED_CONTROLS.length * BOTH_GROUPS + WALK_OPEN_CONTROLS.length + 1
const MOST_BLOCKING_CALLS_PER_WALKING_FRAME = 40
const VOICE_AND_VIEW_CALLS = 2

afterEach(expectKeepInputNeverTurnedOn)

function padPorts(): ClientPortsFake {
  const ports = watchedPorts(NOW)
  ports.controls.setUsingKeyboard(false)
  return ports
}

function openWithPad(mode: UiMode = UiMode.Panels): ReturnType<typeof storeWith> {
  return storeWith({ mode, modality: Modality.Gamepad, pad: primePadSnapshot(NEUTRAL_PAD) })
}

describe('pumpFrame while a menu is open', () => {
  it('blocks every control, the pause buttons on both instances and the pause menu', () => {
    const ports = watchedPorts(NOW)
    pumpFrame(ports, storeWith({ mode: UiMode.Panels }), INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
    expect(ports.controls.disabledThisFrame).toStrictEqual([GuardedControl.FrontendPause, GuardedControl.FrontendPauseAlternate, GuardedControl.FrontendEscape].flatMap((control) => [{ group: ControlGroup.Main, control }, { group: ControlGroup.Frontend, control }]))
    expect(ports.controls.pauseMenuSuppressedThisFrame).toBe(true)
  })

  it('sends pad transitions as numbered intents and starts the unacknowledged clock', () => {
    const ports = padPorts()
    const store = openWithPad()
    ports.controls.setPad({ ...NEUTRAL_PAD, held: new Set([PadControl.FrontendAccept]) })
    pumpFrame(ports, store, INPUT_DEFAULTS)
    ports.clock.advance(LATER)
    ports.controls.setPad(NEUTRAL_PAD)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.nui.sentOfType(ToPage.Intent)).toStrictEqual([
      { type: ToPage.Intent, intent: Intent.Confirm, phase: IntentPhase.Press, source: InputSource.Pad, seq: 1 },
      { type: ToPage.Intent, intent: Intent.Confirm, phase: IntentPhase.Release, source: InputSource.Pad, seq: 2 },
    ])
    expect(store.read().link.intentSeq).toBe(ports.nui.sentOfType(ToPage.Intent).length)
    expect(store.read().link.unackedSince).toBe(NOW)
  })

  it('sends the aim vector while the radial is open', () => {
    const ports = padPorts()
    const store = openWithPad(UiMode.Radial)
    ports.controls.setPad({ ...NEUTRAL_PAD, stick: AIM })
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.nui.sentOfType(ToPage.Stick)).toStrictEqual([{ type: ToPage.Stick, ...AIM }])
  })

  it('does not read the pad in keyboard modality', () => {
    const ports = watchedPorts(NOW)
    pumpFrame(ports, storeWith({ mode: UiMode.Panels, pad: primePadSnapshot(NEUTRAL_PAD) }), INPUT_DEFAULTS)
    expect(ports.controls.calls.map((call) => call.method)).not.toContain('readPad')
  })

  it('primes a missing snapshot without sending anything', () => {
    const ports = padPorts()
    const store = storeWith({ mode: UiMode.Panels, modality: Modality.Gamepad })
    ports.controls.setPad({ ...NEUTRAL_PAD, held: new Set([PadControl.FrontendCancel]) })
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.nui.sentOfType(ToPage.Intent)).toStrictEqual([])
    expect(store.read().pad?.held).toStrictEqual(new Set([PadControl.FrontendCancel]))
  })
})

function blockingCallsOf(ports: ClientPortsFake): number {
  return ports.controls.calls.filter((call) => BLOCKING_METHODS.has(call.method)).length
}

describe('pumpFrame while walking', () => {
  it('blocks a walking frame in one call, the pause and escape controls, the sticks re-enabled and the pause menu, under 40 calls', () => {
    const ports = padPorts()
    pumpFrame(ports, openWithPad(), INPUT_DEFAULTS)
    expect(blockingCallsOf(ports)).toBe(WALKING_BLOCKING_CALLS)
    expect(blockingCallsOf(ports)).toBeLessThan(MOST_BLOCKING_CALLS_PER_WALKING_FRAME)
  })

  it('blocks everything before re-enabling any control, because an enable placed first would be overwritten', () => {
    const ports = padPorts()
    pumpFrame(ports, openWithPad(), INPUT_DEFAULTS)
    const methods = ports.controls.calls.map((call) => call.method)
    expect(methods.lastIndexOf('disableAll')).toBeGreaterThanOrEqual(0)
    expect(methods.indexOf('enable')).toBeGreaterThanOrEqual(0)
    expect(methods.lastIndexOf('disableAll')).toBeLessThan(methods.indexOf('enable'))
    expect(methods.lastIndexOf('disableAll')).toBeLessThan(methods.indexOf('disable'))
  })

  it('adds one call for the voice when the push-to-talk convar re-enables it', () => {
    const ports = padPorts()
    ports.convars.set(PUSH_TO_TALK_CONVAR, PushToTalkPolicy.Reenabled)
    pumpFrame(ports, openWithPad(), INPUT_DEFAULTS)
    expect(blockingCallsOf(ports)).toBe(WALKING_BLOCKING_CALLS + 1)
  })

  it('adds one call for control 0 while a View gesture is held, and stays under 40 with the voice', () => {
    const ports = padPorts()
    ports.convars.set(PUSH_TO_TALK_CONVAR, PushToTalkPolicy.Reenabled)
    ports.controls.pressControl(VIEW_CONTROL)
    pumpFrame(ports, storeWith({ mode: UiMode.Panels, modality: Modality.Gamepad, pad: primePadSnapshot(NEUTRAL_PAD), gesture: HELD_UNTIL_RELEASE }), INPUT_DEFAULTS)
    expect(ports.controls.disabledThisFrame).toContainEqual({ group: ControlGroup.Main, control: VIEW_CONTROL })
    expect(blockingCallsOf(ports)).toBe(WALKING_BLOCKING_CALLS + VOICE_AND_VIEW_CALLS)
    expect(blockingCallsOf(ports)).toBeLessThan(MOST_BLOCKING_CALLS_PER_WALKING_FRAME)
  })
})

describe('pumpFrame at rest', () => {
  it('blocks nothing and stops itself when nothing needs it', () => {
    const ports = watchedPorts(NOW)
    ports.pump.start()
    pumpFrame(ports, storeWith(), INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(false)
    expect(ports.controls.disabledThisFrame).toStrictEqual([])
    expect(ports.pump.isRunning()).toBe(false)
  })
})

describe('pumpFrame when a domain throws', () => {
  it('prints the failing step, still blocks the controls and keeps the pump running', () => {
    const ports = padPorts()
    ports.game.setSituation({ onFoot: false })
    ports.pump.start()
    const store = openWithPad()
    const failingPad = { ...ports, controls: { ...ports.controls, readPad: (): never => { throw new Error('pad exploded') } } }
    pumpFrame(failingPad, store, INPUT_DEFAULTS)
    expect(ports.console.printed).toStrictEqual([`${FRAME_STEP_FAILED_LINE} (${FrameStep.Pad}): pad exploded`])
    expect(ports.controls.allDisabledThisFrame).toBe(true)
    expect(ports.pump.isRunning()).toBe(true)
    ports.controls.endFrame()
    ports.controls.setPad({ ...NEUTRAL_PAD, held: new Set([PadControl.FrontendUp]) })
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.nui.sentOfType(ToPage.Intent)).toHaveLength(1)
  })

  it('keeps control 0 blocked when the gesture step throws during a pad hold', () => {
    const ports = padPorts()
    const store = storeWith({ gesture: { phase: GesturePhase.Pressed, startedAt: NOW } })
    const failingRead = { ...ports, controls: { ...ports.controls, isDisabledPressed: (): never => { throw new Error('read failed') } } }
    pumpFrame(failingRead, store, INPUT_DEFAULTS)
    expect(ports.controls.disabledThisFrame).toContainEqual({ group: ControlGroup.Main, control: 0 })
    expect(ports.console.printed).toStrictEqual([`${FRAME_STEP_FAILED_LINE} (${FrameStep.Gesture}): read failed`])
  })
})
