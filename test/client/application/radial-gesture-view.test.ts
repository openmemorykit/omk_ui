import { afterEach, describe, expect, it } from 'vitest'
import { pumpFrame } from '../../../src/client/application/pump-inputs'
import { idleFrame } from '../../../src/client/application/radial-gesture'
import { ControlGroup } from '../../../src/client/domain/focus-policy'
import { GesturePhase } from '../../../src/client/domain/open-gesture'
import { VIEW_CONTROL } from '../../../src/client/domain/release-guard'
import { Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { ToPage } from '../../../src/protocol/to-page'
import { CameraViewMode } from '../../../src/shared/config/camera-view-mode'
import { INPUT_DEFAULTS } from '../../../src/shared/config/config-schema'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { expectKeepInputNeverTurnedOn, linesOf, REGISTRY_WITH_RADIAL_ENTRY, storeWith, watchedPorts } from './watched-ports'

const INPUT = INPUT_DEFAULTS

afterEach(expectKeepInputNeverTurnedOn)

function readyStore(): ReturnType<typeof storeWith> {
  return storeWith({ registry: REGISTRY_WITH_RADIAL_ENTRY })
}

function pressView(ports: ReturnType<typeof watchedPorts>, store: ReturnType<typeof storeWith>): void {
  ports.controls.setUsingKeyboard(false)
  ports.controls.pressControl(VIEW_CONTROL)
  idleFrame(ports, store, INPUT)
}

describe('a View press that follows keyboard use', () => {
  it('takes a View press read in keyboard modality for a pad press when the pad is read on the next frame with View still held', () => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.pressControl(VIEW_CONTROL)
    idleFrame(ports, store, INPUT)
    expect(store.read().gesture.phase).toBe(GesturePhase.Idle)
    ports.controls.endFrame()
    ports.controls.setUsingKeyboard(false)
    idleFrame(ports, store, INPUT)
    expect(store.read().gesture.phase).toBe(GesturePhase.Pressed)
    expect(store.read().modality).toBe(Modality.Gamepad)
    expect(ports.controls.disabledThisFrame).toStrictEqual([{ group: ControlGroup.Main, control: VIEW_CONTROL }])
  })

  it('drops a View press that is still read in keyboard modality on the next frame, so V never opens the radial', () => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.pressControl(VIEW_CONTROL)
    idleFrame(ports, store, INPUT)
    ports.controls.endFrame()
    idleFrame(ports, store, INPUT)
    ports.controls.endFrame()
    ports.controls.setUsingKeyboard(false)
    idleFrame(ports, store, INPUT)
    expect(store.read().gesture.phase).toBe(GesturePhase.Idle)
    expect(ports.controls.disabledThisFrame).toStrictEqual([])
  })

  it('leaves no phantom press when the kit leaves Idle and comes back with View still held', () => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.pressControl(VIEW_CONTROL)
    idleFrame(ports, store, INPUT)
    ports.controls.endFrame()
    store.write({ ...store.read(), mode: UiMode.Panels })
    idleFrame(ports, store, INPUT)
    expect(store.read().viewPressUnconfirmed).toBe(false)
    store.write({ ...store.read(), mode: UiMode.Idle })
    ports.controls.setUsingKeyboard(false)
    idleFrame(ports, store, INPUT)
    expect(store.read().gesture.phase).toBe(GesturePhase.Idle)
    expect(ports.controls.disabledThisFrame).toStrictEqual([])
  })

  it('drops a View press read in keyboard modality when View is already released on the next frame', () => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.pressControl(VIEW_CONTROL)
    idleFrame(ports, store, INPUT)
    ports.controls.endFrame()
    ports.controls.releaseControl(VIEW_CONTROL)
    ports.controls.setUsingKeyboard(false)
    idleFrame(ports, store, INPUT)
    expect(store.read().gesture.phase).toBe(GesturePhase.Idle)
  })
})

describe('what the kit does with View besides opening the radial', () => {
  it('keeps control 0 blocked after a resume by View until View is released, so the game does not change the view', () => {
    const ports = watchedPorts()
    const store = storeWith({ registry: REGISTRY_WITH_RADIAL_ENTRY, mode: UiMode.Panels, paused: true, modality: Modality.Gamepad })
    pressView(ports, store)
    expect(ports.controls.disabledThisFrame).toContainEqual({ group: ControlGroup.Main, control: VIEW_CONTROL })
    expect(ports.pump.isRunning()).toBe(true)
    ports.controls.endFrame()
    pumpFrame(ports, store, INPUT)
    expect(ports.controls.disabledThisFrame).toContainEqual({ group: ControlGroup.Main, control: VIEW_CONTROL })
    ports.controls.endFrame()
    ports.controls.releaseControl(VIEW_CONTROL)
    pumpFrame(ports, store, INPUT)
    expect(ports.controls.disabledThisFrame).toContainEqual({ group: ControlGroup.Main, control: VIEW_CONTROL })
    expect(store.read().gesture.phase).toBe(GesturePhase.Idle)
    expect(ports.nui.sentOfType(ToPage.OpenRadial)).toStrictEqual([])
  })

  it('traces the view before and after a long press, so a flash of the other view can be matched with the game state', () => {
    const ports = watchedPorts()
    const store = readyStore()
    pressView(ports, store)
    ports.camera.setMode(0, CameraViewMode.FirstPerson)
    ports.clock.advance(INPUT.padHoldMs)
    pumpFrame(ports, store, INPUT)
    expect(linesOf(store, ReportKind.LongPressView).map((line) => line.data)).toStrictEqual([{ context: 0, before: CameraViewMode.ThirdPersonNear, actual: CameraViewMode.FirstPerson }])
    expect(linesOf(store, ReportKind.CameraReplayed)).toStrictEqual([])
    expect(ports.camera.writes).toStrictEqual([])
    ports.controls.endFrame()
    pumpFrame(ports, store, INPUT)
    expect(linesOf(store, ReportKind.LongPressView)).toHaveLength(1)
  })

  it('traces the view of a press that is released after the threshold as a long press too', () => {
    const ports = watchedPorts()
    const store = readyStore()
    pressView(ports, store)
    ports.controls.endFrame()
    ports.clock.advance(INPUT.padHoldMs)
    ports.controls.releaseControl(VIEW_CONTROL)
    pumpFrame(ports, store, INPUT)
    expect(linesOf(store, ReportKind.LongPressView)).toHaveLength(1)
    expect(ports.camera.writes).toStrictEqual([])
  })

  it('does not record the view for a refused press', () => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.game.setSituation({ screenFaded: true })
    pressView(ports, store)
    ports.clock.advance(INPUT.padHoldMs)
    pumpFrame(ports, store, INPUT)
    expect(linesOf(store, ReportKind.LongPressView)).toStrictEqual([])
  })
})
