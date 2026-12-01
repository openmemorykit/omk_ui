import type { ValueOf } from '@openmemorykit/core/shared'

const UNKNOWN_ERROR = 'unknown error'

export const HostWarning = {
  BootRefused: 'bootRefused',
  SendWithoutToken: 'sendWithoutToken',
  UnknownCallback: 'unknownCallback',
  CallbackFailed: 'callbackFailed',
  ListenerFailed: 'listenerFailed',
  MessageUnreadable: 'messageUnreadable',
  QueuedBeforeBoot: 'queuedBeforeBoot',
  PendingDropped: 'pendingDropped',
  OriginJournalFailed: 'originJournalFailed',
  OriginPendingDropped: 'originPendingDropped',
  OriginCountFailed: 'originCountFailed',
} as const
export type HostWarning = ValueOf<typeof HostWarning>

export type Warn = (kind: HostWarning, detail: string) => void

export function describeError(error: unknown): string {
  try {
    return error instanceof Error ? `${error.name}: ${error.message}` : typeof error
  } catch {
    return UNKNOWN_ERROR
  }
}
