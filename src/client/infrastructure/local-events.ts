import { KIT_READY_EVENT } from '@openmemorykit/ui/contract'
import type { LocalEvents } from '../application/ports'
import { guardedCall, type FailureHandler } from '../../shared/guarded-call'

export function createLocalEvents(onFailure: FailureHandler): LocalEvents {
  return {
    emitReady: () => {
      guardedCall(onFailure, `emit ${KIT_READY_EVENT}`, () => emit(KIT_READY_EVENT), undefined)
    },
  }
}
