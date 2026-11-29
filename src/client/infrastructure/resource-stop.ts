import { guardedCall, type FailureHandler } from '../../shared/guarded-call'

export const RESOURCE_STOP_EVENT = 'onResourceStop'
export const ResourceStopOperation = { Register: `register ${RESOURCE_STOP_EVENT}`, Event: RESOURCE_STOP_EVENT } as const

export interface ResourceStopHandlers {
  readonly onOtherResourceStopped: (name: string) => void
  readonly onSelfStopping: () => void
  readonly onForgedStop: (caller: string) => void
}

const STOP_TRIGGERED_BY_ENGINE = ''
const UNKNOWN_CALLER = '-'

function forgingCaller(): string | null {
  const caller: unknown = GetInvokingResource()
  if (caller === null || caller === undefined || caller === STOP_TRIGGERED_BY_ENGINE) return null
  return typeof caller === 'string' ? caller : UNKNOWN_CALLER
}

export function registerResourceStop(handlers: ResourceStopHandlers, onFailure: FailureHandler): void {
  guardedCall(onFailure, ResourceStopOperation.Register, () => {
    on(RESOURCE_STOP_EVENT, (stoppedName: unknown) => {
      if (typeof stoppedName !== 'string') return
      guardedCall(onFailure, ResourceStopOperation.Event, () => {
        const caller = forgingCaller()
        if (caller !== null) handlers.onForgedStop(caller)
        else if (stoppedName === GetCurrentResourceName()) handlers.onSelfStopping()
        else handlers.onOtherResourceStopped(stoppedName)
      }, undefined)
    })
  }, undefined)
}
