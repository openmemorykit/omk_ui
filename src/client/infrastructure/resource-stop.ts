import { guardedCall, type FailureHandler } from '../../shared/guarded-call'

export const RESOURCE_STOP_EVENT = 'onResourceStop'
export const ResourceStopOperation = { Register: `register ${RESOURCE_STOP_EVENT}`, Event: RESOURCE_STOP_EVENT } as const
export const ResourceState = { Stopping: 'stopping', Stopped: 'stopped' } as const

const STOP_STATES: readonly string[] = Object.values(ResourceState)

export interface ResourceStopHandlers {
  readonly onOtherResourceStopped: (name: string) => void
  readonly onSelfStopping: () => void
  readonly onForgedStop: () => void
}

function isReallyStopping(name: string): boolean {
  return STOP_STATES.includes(GetResourceState(name))
}

export function registerResourceStop(handlers: ResourceStopHandlers, onFailure: FailureHandler): void {
  guardedCall(onFailure, ResourceStopOperation.Register, () => {
    on(RESOURCE_STOP_EVENT, (stoppedName: unknown) => {
      if (typeof stoppedName !== 'string') return
      guardedCall(onFailure, ResourceStopOperation.Event, () => {
        if (!isReallyStopping(stoppedName)) handlers.onForgedStop()
        else if (stoppedName === GetCurrentResourceName()) handlers.onSelfStopping()
        else handlers.onOtherResourceStopped(stoppedName)
      }, undefined)
    })
  }, undefined)
}
