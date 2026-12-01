import { createFivemServerTransport } from '@openmemorykit/core/server'
import { isPlayerSource } from '@openmemorykit/core/shared'
import { guardedCall, type FailureHandler } from '../../shared/guarded-call'
import { NetEvent } from '../../shared/net/net-events'

export type ClientReadyHandler = (source: number) => void

export function registerClientReadyEvent(clientReady: ClientReadyHandler, onFailure: FailureHandler): void {
  createFivemServerTransport().onFromClient(NetEvent.ClientReady, (_payload, source) => {
    if (isPlayerSource(source)) guardedCall(onFailure, NetEvent.ClientReady, () => clientReady(source), undefined)
  })
}
