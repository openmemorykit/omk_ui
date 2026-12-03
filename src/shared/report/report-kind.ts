import type { ValueOf } from '@openmemorykit/core/shared'
import { PageTraceKind } from './page-trace-kind'

export const ReportKind = {
  ConfigApplied: 'configApplied',
  ModeChanged: 'modeChanged',
  PagePaused: 'pagePaused',
  PageReloaded: 'pageReloaded',
  StackChanged: 'stackChanged',
  FocusApplied: 'focusApplied',
  ModalityChanged: 'modalityChanged',
  BindingRead: 'bindingRead',
  CameraReplayed: 'cameraReplayed',
  LongPressView: 'longPressView',
  ReleaseGuard: 'releaseGuard',
  TextEntry: 'textEntry',
  OpenRefused: 'openRefused',
  ContractRefused: 'contractRefused',
  UnknownField: 'unknownField',
  CallLimited: 'callLimited',
  ForgedCall: 'forgedCall',
  ReplyUndelivered: 'replyUndelivered',
  FormTimeout: PageTraceKind.FormTimeout,
  PromptChanged: 'promptChanged',
  PanelPainted: PageTraceKind.PanelPainted,
  PageError: 'pageError',
  PageUnresponsive: 'pageUnresponsive',
  Snapshot: 'snapshot',
  ConfirmAsked: 'confirmAsked',
  DemoReply: 'demoReply',
  Intent: 'intent',
  MessageOrigin: PageTraceKind.MessageOrigin,
} as const
export type ReportKind = ValueOf<typeof ReportKind>
