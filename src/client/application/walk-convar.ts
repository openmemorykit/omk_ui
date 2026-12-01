import { convarChoice, readConvar, type ConvarReading } from '@openmemorykit/core/shared'
import { WalkPolicy } from '../domain/focus-policy'
import { CONSOLE_PREFIX, ONCE_PER_KIT_LIFETIME, printLimited } from './limited-console'
import type { ClientPorts } from './ports'
import type { SessionStore } from './session-state'

export const WALK_CONVAR = 'omk_ui_walk'

const WalkSchema = convarChoice(WalkPolicy)
const UNKNOWN_WALK_VALUE_KEY = 'walk-convar'

export function readWalkConvar(ports: ClientPorts): ConvarReading<WalkPolicy> {
  return readConvar(ports.convars, WALK_CONVAR, WalkSchema, WalkPolicy.On)
}

export function warnOnUnknownWalkValue(ports: ClientPorts, store: SessionStore): void {
  const { warning } = readWalkConvar(ports)
  if (warning === null) return
  printLimited(ports, store, UNKNOWN_WALK_VALUE_KEY, ONCE_PER_KIT_LIFETIME, `${CONSOLE_PREFIX} convar ${WALK_CONVAR}: unknown value "${warning.raw}", walking stays ${WalkPolicy.On}`)
}
