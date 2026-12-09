import type { ValueOf } from '@openmemorykit/core/shared'
import { Modality } from '../../protocol/intents'
import { GuardedControl } from './release-guard'
import { UiMode } from '../../protocol/page-vocabulary'
import { WALK_OPEN_CONTROLS } from './walk-controls'

export const ControlGroup = { Main: 0, Frontend: 2 } as const
export type ControlGroup = ValueOf<typeof ControlGroup>

export interface ControlRef {
  readonly group: ControlGroup
  readonly control: number
}

export const PushToTalkPolicy = { Blocked: 'blocked', Reenabled: 'reenabled' } as const
export type PushToTalkPolicy = ValueOf<typeof PushToTalkPolicy>

export const WalkPolicy = { On: 'on', Off: 'off' } as const
export type WalkPolicy = ValueOf<typeof WalkPolicy>

export const PUSH_TO_TALK_CONTROL = 249
export const ALWAYS_BLOCKED_CONTROLS: readonly number[] = Object.freeze([GuardedControl.FrontendPause, GuardedControl.FrontendPauseAlternate, GuardedControl.FrontendEscape])

export interface FocusContext {
  readonly mode: UiMode
  readonly modality: Modality
  readonly paused: boolean
  readonly awaitingEscapeRelease: boolean
  readonly releaseGuardControls: readonly number[]
  readonly textEntryActive: boolean
  readonly pushToTalk: PushToTalkPolicy
  readonly walk: WalkPolicy
  readonly onFoot: boolean
}

export interface FocusDecision {
  readonly focus: boolean
  readonly cursor: boolean
  readonly keepInput: boolean | null
  readonly disableAllControls: boolean
  readonly blocked: readonly ControlRef[]
  readonly enabled: readonly ControlRef[]
  readonly suppressPauseMenu: boolean
  readonly walking: boolean
}

const GROUPS: readonly ControlGroup[] = Object.freeze([ControlGroup.Main, ControlGroup.Frontend])
const NO_REFS: readonly ControlRef[] = Object.freeze([])

function everyGroup(controls: readonly number[]): readonly ControlRef[] {
  return Object.freeze(controls.flatMap((control) => GROUPS.map((group) => Object.freeze({ group, control }))))
}

const ALWAYS_BLOCKED_REFS = everyGroup(ALWAYS_BLOCKED_CONTROLS)
const WALK_OPEN_REFS: readonly ControlRef[] = Object.freeze(WALK_OPEN_CONTROLS.map((control) => Object.freeze({ group: ControlGroup.Main, control })))
const PUSH_TO_TALK_REFS: readonly ControlRef[] = Object.freeze([Object.freeze({ group: ControlGroup.Main, control: PUSH_TO_TALK_CONTROL })])
const WALK_OPEN_WITH_VOICE_REFS: readonly ControlRef[] = Object.freeze([...WALK_OPEN_REFS, ...PUSH_TO_TALK_REFS])

const PAUSED_DECISION: FocusDecision = Object.freeze({
  focus: false,
  cursor: false,
  keepInput: null,
  disableAllControls: false,
  blocked: NO_REFS,
  enabled: NO_REFS,
  suppressPauseMenu: false,
  walking: false,
})

function isActiveMode(mode: UiMode): boolean {
  return mode === UiMode.Radial || mode === UiMode.Panels || mode === UiMode.Waiting
}

function isWalking(context: FocusContext): boolean {
  return context.walk === WalkPolicy.On && context.modality === Modality.Gamepad && context.mode === UiMode.Panels && context.onFoot && !context.textEntryActive
}

function isPushToTalkOpen(context: FocusContext): boolean {
  return context.pushToTalk === PushToTalkPolicy.Reenabled && !context.textEntryActive
}

function pushToTalkRefs(context: FocusContext): readonly ControlRef[] {
  return isPushToTalkOpen(context) ? PUSH_TO_TALK_REFS : NO_REFS
}

function holdingDecision(cursor: boolean, context: FocusContext): FocusDecision {
  return Object.freeze({
    focus: true,
    cursor,
    keepInput: false,
    disableAllControls: true,
    blocked: ALWAYS_BLOCKED_REFS,
    enabled: pushToTalkRefs(context),
    suppressPauseMenu: true,
    walking: false,
  })
}

function walkingDecision(context: FocusContext): FocusDecision {
  return Object.freeze({
    focus: true,
    cursor: false,
    keepInput: false,
    disableAllControls: true,
    blocked: ALWAYS_BLOCKED_REFS,
    enabled: isPushToTalkOpen(context) ? WALK_OPEN_WITH_VOICE_REFS : WALK_OPEN_REFS,
    suppressPauseMenu: true,
    walking: true,
  })
}

function idleDecision(guardControls: readonly number[]): FocusDecision {
  return Object.freeze({
    focus: false,
    cursor: false,
    keepInput: false,
    disableAllControls: false,
    blocked: everyGroup(Array.isArray(guardControls) ? guardControls : []),
    enabled: NO_REFS,
    suppressPauseMenu: false,
    walking: false,
  })
}

export function decideFocus(context: FocusContext): FocusDecision {
  if (context.paused) return PAUSED_DECISION
  if (context.awaitingEscapeRelease) return holdingDecision(false, context)
  if (isWalking(context)) return walkingDecision(context)
  if (isActiveMode(context.mode)) return holdingDecision(context.mode !== UiMode.Waiting && context.modality === Modality.KeyboardMouse, context)
  return idleDecision(context.releaseGuardControls)
}
