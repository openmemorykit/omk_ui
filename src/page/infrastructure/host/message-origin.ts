import type { ValueOf } from '@openmemorykit/core/shared'

export const UNREADABLE_ORIGIN = 'unreadable'

const ORIGIN_MAX_LENGTH = 200
const UNKNOWN_ORIGIN = 'unknown'
const START = 0

export const MessageSource = { Self: 'self', Parent: 'parent', Top: 'top', None: 'none', Other: 'other' } as const
export type MessageSource = ValueOf<typeof MessageSource>

export function originOf(event: MessageEvent<unknown>): string {
  try {
    return event.origin.length === START ? UNKNOWN_ORIGIN : event.origin.slice(START, ORIGIN_MAX_LENGTH)
  } catch {
    return UNREADABLE_ORIGIN
  }
}

export function sourceOf(win: Window, event: MessageEvent<unknown>): MessageSource {
  if (event.source === null) return MessageSource.None
  if (event.source === win) return MessageSource.Self
  if (event.source === win.parent) return MessageSource.Parent
  return event.source === win.top ? MessageSource.Top : MessageSource.Other
}
