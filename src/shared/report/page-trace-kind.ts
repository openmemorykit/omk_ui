import type { ValueOf } from '@openmemorykit/core/shared'

export const PageTraceKind = {
  FormTimeout: 'formTimeout',
  PanelPainted: 'panelPainted',
  MessageOrigin: 'messageOrigin',
} as const
export type PageTraceKind = ValueOf<typeof PageTraceKind>
