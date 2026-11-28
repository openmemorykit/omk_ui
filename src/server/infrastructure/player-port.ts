import { createPlayerDirectory } from '@openmemorykit/core/server'
import { isPlayerSource } from '@openmemorykit/core/shared'
import { guardedCall, type FailureHandler } from '../../shared/guarded-call'
import type { PlayerPort } from '../application/ports'

const EXISTS_OPERATION = 'DoesPlayerExist'

export function createPlayerPort(onFailure: FailureHandler): PlayerPort {
  const directory = createPlayerDirectory()
  return {
    exists: (source) => isPlayerSource(source) && guardedCall(onFailure, EXISTS_OPERATION, () => DoesPlayerExist(String(source)), false),
    list: () => directory.connected(),
  }
}
