import { afterEach, describe, expect, it } from 'vitest'
import { pumpFrame } from '../../../src/client/application/pump-inputs'
import { idleFrame } from '../../../src/client/application/radial-gesture'
import { ControlGroup } from '../../../src/client/domain/focus-policy'
import { GesturePhase } from '../../../src/client/domain/open-gesture'
import { VIEW_CONTROL } from '../../../src/client/domain/release-guard'
import { ViewPressVerdict, verdictOfViewPress } from '../../../src/client/domain/view-press'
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

describe('the idle tick reads as few natives as the verdict allows', () => {
  const methodsRead = (ports: ReturnType<typeof watchedPorts>): string[] => ports.controls.calls.map((call) => call.method).filter((method) => method.startsWith('is'))

  it('reads only the just-pressed state on a resting frame', () => {
    const ports = watchedPorts()
    const store = readyStore()
    idleFrame(ports, store, INPUT)
    expect(ports.controls.calls).toStrictEqual([{ method: 'isJustPressed', args: [VIEW_CONTROL] }])
  })

  it('reads the modality in the same frame as a press', () => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.setUsingKeyboard(false)
    ports.controls.pressControl(VIEW_CONTROL)
    idleFrame(ports, store, INPUT)
    expect(methodsRead(ports)).toStrictEqual(['isJustPressed', 'isUsingKeyboard'])
    expect(store.read().gesture.phase).toBe(GesturePhase.Pressed)
  })

  it('reads the held state and the modality in full on the frame that follows a keyboard reading', () => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.pressControl(VIEW_CONTROL)
    idleFrame(ports, store, INPUT)
    ports.controls.endFrame()
    const readBefore = ports.controls.calls.length
    ports.controls.setUsingKeyboard(false)
    idleFrame(ports, store, INPUT)
    expect(ports.controls.calls.slice(readBefore).map((call) => call.method).filter((method) => method.startsWith('is'))).toStrictEqual(['isJustPressed', 'isUsingKeyboard', 'isDisabledPressed'])
  })

  const everyReading = [Modality.Gamepad, Modality.KeyboardMouse].flatMap((modality) =>
    [false, true].flatMap((justPressed) => [false, true].flatMap((held) => [false, true].map((keyboardReadingLastFrame) => ({ modality, justPressed, held, keyboardReadingLastFrame })))),
  )

  it.each(everyReading)('gives the verdict of verdictOfViewPress for %o', (reading) => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.setUsingKeyboard(reading.modality === Modality.KeyboardMouse)
    if (reading.held) ports.controls.pressControl(VIEW_CONTROL)
    if (!reading.justPressed) ports.controls.endFrame()
    if (reading.justPressed && !reading.held) {
      ports.controls.pressControl(VIEW_CONTROL)
      ports.controls.releaseControl(VIEW_CONTROL)
    }
    store.write({ ...store.read(), viewPressUnconfirmed: reading.keyboardReadingLastFrame })
    idleFrame(ports, store, INPUT)
    const verdict = verdictOfViewPress(reading)
    expect(store.read().gesture.phase === GesturePhase.Pressed).toBe(verdict === ViewPressVerdict.PadPress)
    expect(store.read().viewPressUnconfirmed).toBe(verdict === ViewPressVerdict.ToConfirmNextFrame)
  })

  it.each(everyReading)('reads only the natives that the verdict needs for %o', (reading) => {
    const ports = watchedPorts()
    const store = readyStore()
    ports.controls.setUsingKeyboard(reading.modality === Modality.KeyboardMouse)
    if (reading.held) ports.controls.pressControl(VIEW_CONTROL)
    if (!reading.justPressed) ports.controls.endFrame()
    if (reading.justPressed && !reading.held) {
      ports.controls.pressControl(VIEW_CONTROL)
      ports.controls.releaseControl(VIEW_CONTROL)
    }
    store.write({ ...store.read(), viewPressUnconfirmed: reading.keyboardReadingLastFrame })
    idleFrame(ports, store, INPUT)
    const modalityNeeded = reading.justPressed || reading.keyboardReadingLastFrame
    expect(methodsRead(ports)).toStrictEqual(['isJustPressed', ...(modalityNeeded ? ['isUsingKeyboard'] : []), ...(reading.keyboardReadingLastFrame ? ['isDisabledPressed'] : [])])
  })
})
