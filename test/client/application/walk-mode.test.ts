import { afterEach, describe, expect, it } from 'vitest'
import { WALK_CONVAR } from '../../../src/client/application/walk-convar'
import { pumpFrame } from '../../../src/client/application/pump-inputs'
import { ControlGroup, PUSH_TO_TALK_CONTROL, PushToTalkPolicy, WalkPolicy } from '../../../src/client/domain/focus-policy'
import { primePadSnapshot } from '../../../src/client/domain/pad-snapshot'
import { Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { INPUT_DEFAULTS } from '../../../src/shared/config/config-schema'
import { PUSH_TO_TALK_CONVAR } from '../../../src/client/application/apply-focus'
import { NEUTRAL_PAD } from '../fakes/controls-fake'
import type { ClientPortsFake } from '../fakes/client-ports-fake'
import { expectKeepInputNeverTurnedOn, storeWith, watchedPorts } from './watched-ports'

const NOW = 2000
const SPRINT = { group: ControlGroup.Main, control: 21 }
const MOVE_UP_DOWN = 31
const TWO_FRAMES = 2

afterEach(expectKeepInputNeverTurnedOn)

function padPorts(): ClientPortsFake {
  const ports = watchedPorts(NOW)
  ports.controls.setUsingKeyboard(false)
  return ports
}

const panelsOnPad = (): ReturnType<typeof storeWith> => storeWith({ mode: UiMode.Panels, modality: Modality.Gamepad, pad: primePadSnapshot(NEUTRAL_PAD) })

describe('pumpFrame in walk mode', () => {
  it('walks by default: the controls stay enabled, the buttons of the pad are blocked one by one, the convar is read at every frame', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    pumpFrame(ports, store, INPUT_DEFAULTS)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(false)
    expect(ports.controls.disabledThisFrame).toContainEqual(SPRINT)
    expect(ports.controls.disabledThisFrame.map(({ control }) => control)).not.toContain(MOVE_UP_DOWN)
    expect(ports.controls.pauseMenuSuppressedThisFrame).toBe(true)
    expect(ports.convars.requested.filter((name) => name === WALK_CONVAR).length).toBeGreaterThanOrEqual(TWO_FRAMES)
    expect(ports.console.printed).toStrictEqual([])
  })

  it('blocks everything again with the convar off', () => {
    const ports = padPorts()
    ports.convars.set(WALK_CONVAR, WalkPolicy.Off)
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
  })

  it('blocks everything again off foot', () => {
    const ports = padPorts()
    ports.game.setSituation({ onFoot: false })
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(true)
  })

  it('walks on an unknown convar value, and says so in one line', () => {
    const ports = padPorts()
    const store = panelsOnPad()
    ports.convars.set(WALK_CONVAR, 'sideways')
    pumpFrame(ports, store, INPUT_DEFAULTS)
    pumpFrame(ports, store, INPUT_DEFAULTS)
    expect(ports.controls.allDisabledThisFrame).toBe(false)
    expect(ports.console.printed).toHaveLength(1)
    expect(ports.console.printed[0]).toContain(WALK_CONVAR)
    expect(ports.console.printed[0]).toContain('sideways')
  })

  it('keeps the voice re-enabled while walking', () => {
    const ports = padPorts()
    ports.convars.set(PUSH_TO_TALK_CONVAR, PushToTalkPolicy.Reenabled)
    pumpFrame(ports, panelsOnPad(), INPUT_DEFAULTS)
    expect(ports.controls.enabledThisFrame).toStrictEqual([{ group: ControlGroup.Main, control: PUSH_TO_TALK_CONTROL }])
  })
})
