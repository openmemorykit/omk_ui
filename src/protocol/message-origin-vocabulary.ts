import type { ValueOf } from '@openmemorykit/core/shared'

export const MESSAGE_ORIGIN_MAX_LENGTH = 200

export const MessageSource = { Self: 'self', Parent: 'parent', Top: 'top', None: 'none', Other: 'other' } as const
export type MessageSource = ValueOf<typeof MessageSource>
