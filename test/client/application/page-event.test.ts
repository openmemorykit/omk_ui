import { CloseReason, KitExport, OpenBlocker, ReplyKind } from '@openmemorykit/ui/contract'
import { describe, expect, it } from 'vitest'
import { closeEverything } from '../../../src/client/application/close-everything'
import { traceOpenRefused } from '../../../src/client/application/open-refusal'
import { handleContractCall } from '../../../src/client/application/contract-call'
import { applyPageEvent, isAdministrationClose } from '../../../src/client/application/page-event'
import { receivePageMessage } from '../../../src/client/application/page-messages'
import { FromPage } from '../../../src/protocol/from-page'
import { READY_INTERVAL_MS, receiveReady } from '../../../src/client/application/boot-page'
import { firstOpenBlocker, OpenPurpose, openConditionsFrom } from '../../../src/client/domain/open-blockers'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { PAGE_EVENT_MAX_REPLIES } from '../../../src/protocol/page-event'
import { ToPage } from '../../../src/protocol/to-page'
import type { OwnedReply, StackEntry } from '../../../src/protocol/stack'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { FixtureOwner, OWNED_LIST_PANEL } from '../../fixtures/owned'
import { LIST_PANEL } from '../../fixtures/panels'
import { LOCAL_REPLIES, PAGE_REPLIES } from '../../fixtures/replies'
import { REMOVE_CONFIRM } from '../../fixtures/surfaces'
import { createReadyHarness, tracedOfKind, withToken, type UseCaseHarness } from './use-case-harness'

const TWO_BOOTS = 2
const THREE_BOOTS = 3
const FORCED_BOOT_INTERVAL_MS = 1000

const LIST_ENTRY: StackEntry = { panelId: OWNED_LIST_PANEL.panel.id, owner: FixtureOwner.Whitelist }
const FUTURE_SEQ = 99
const THREE_REFUSALS = 3

function sendEvent(harness: UseCaseHarness, appliedCommandSeq: number | null, entries: readonly StackEntry[], replies: readonly OwnedReply[]): void {
  const stack = appliedCommandSeq === null ? null : { appliedCommandSeq, entries }
  applyPageEvent(harness.context, withToken(harness, { event: { stack, replies } }))
}

function withListOpen(): UseCaseHarness {
  const harness = createReadyHarness()
  handleContractCall(harness.context, KitExport.OpenPanel, FixtureOwner.Whitelist, [LIST_PANEL])
  return harness
}

const backFromList: OwnedReply = { owner: FixtureOwner.Whitelist, reply: PAGE_REPLIES[ReplyKind.PanelClosed] }
const PAGE_CLOSED_BY_CLOSE_ALL = { kind: ReplyKind.PanelClosed, panelId: OWNED_LIST_PANEL.panel.id, reason: CloseReason.CloseAll } as const
const radialSelection: OwnedReply = { owner: FixtureOwner.Garage, reply: { ...PAGE_REPLIES[ReplyKind.RadialSelected], entryId: 'garage/main' } }

function blockerFor(harness: UseCaseHarness, caller: string): OpenBlocker | null {
  const situation = { pauseMenuActive: false, otherNuiFocus: false, screenFaded: false, driving: false, vehicleSpeedMetersPerSecond: 0, vehicleSpeedLimitKmh: 0, radialEntryCount: 1 }
  return firstOpenBlocker(openConditionsFrom(harness.store.read().gate, { ...situation, caller, now: harness.ports.clock.now() }), OpenPurpose.OwnerCall)
}

describe('applyPageEvent', () => {
  it('applies the stack snapshot to the registry, then delivers each reply localized, in order', () => {
    const harness = withListOpen()
    sendEvent(harness, 1, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_REPLIES[ReplyKind.ItemSelected] }, backFromList])
    expect(harness.store.read().registry.stack).toStrictEqual([])
    expect(harness.ports.replies.delivered.map((delivered) => delivered.reply)).toStrictEqual([LOCAL_REPLIES[ReplyKind.ItemSelected], LOCAL_REPLIES[ReplyKind.PanelClosed]])
    expect(tracedOfKind(harness, ReportKind.StackChanged).at(-1)?.data).toStrictEqual({ appliedCommandSeq: 1, panels: [] })
  })

  it('replays its own commands past the applied number', () => {
    const harness = withListOpen()
    sendEvent(harness, 0, [], [])
    expect(harness.store.read().registry.stack.map((registered) => registered.panel.id)).toStrictEqual([LIST_PANEL.id])
  })

  it('logs ReplyUndelivered when the owner export fails, and keeps delivering the others', () => {
    const harness = withListOpen()
    harness.ports.replies.refuseOwner(FixtureOwner.Whitelist)
    sendEvent(harness, 1, [], [backFromList, radialSelection])
    expect(tracedOfKind(harness, ReportKind.ReplyUndelivered).map((line) => line.data)).toStrictEqual([{ owner: FixtureOwner.Whitelist, reply: ReplyKind.PanelClosed }])
    expect(harness.ports.replies.delivered.map((delivered) => delivered.owner)).toStrictEqual([FixtureOwner.Garage])
  })

  it('treats an owner export that throws as undelivered', () => {
    const harness = withListOpen()
    const throwing = { ...harness.context, ports: { ...harness.ports, replies: { deliver: (): boolean => { throw new Error('stopped') } } } }
    applyPageEvent(throwing, withToken(harness, { event: { stack: { appliedCommandSeq: 1, entries: [] }, replies: [backFromList] } }))
    expect(tracedOfKind(harness, ReportKind.ReplyUndelivered)).toHaveLength(1)
  })

  it('delivers from a frozen copy of the list', () => {
    const harness = withListOpen()
    const replies = [backFromList]
    const delivered: OwnedReply[] = []
    const growing = { ...harness.context, ports: { ...harness.ports, replies: { deliver: (): boolean => { delivered.push(backFromList); replies.push(radialSelection); return true } } } }
    applyPageEvent(growing, withToken(harness, { event: { stack: { appliedCommandSeq: 1, entries: [] }, replies } }))
    expect(delivered).toHaveLength(1)
  })

  it('refuses more replies than one event can carry', () => {
    const harness = withListOpen()
    sendEvent(harness, 1, [], Array.from({ length: PAGE_EVENT_MAX_REPLIES + 1 }, () => backFromList))
    expect(harness.ports.replies.attempts).toStrictEqual([])
    expect(harness.store.read().registry.stack).toHaveLength(1)
  })

  it.each([null, {}, { event: null }])('ignores an unreadable body %j', (body) => {
    const harness = withListOpen()
    applyPageEvent(harness.context, body)
    expect(harness.store.read().registry.stack).toHaveLength(1)
    expect(harness.ports.console.printed).toHaveLength(1)
  })

  it('drops a reply whose fields do not match the contract', () => {
    const harness = withListOpen()
    sendEvent(harness, null, [], [{ owner: FixtureOwner.Whitelist, reply: { ...PAGE_REPLIES[ReplyKind.ItemSelected], itemId: 'Bad Item' } }])
    expect(harness.ports.replies.attempts).toStrictEqual([])
  })

  it('forces a Boot when the snapshot cannot be reconciled, and drops the event', () => {
    const harness = withListOpen()
    sendEvent(harness, FUTURE_SEQ, [], [backFromList])
    expect(harness.ports.nui.boots).toHaveLength(TWO_BOOTS)
    expect(harness.ports.replies.attempts).toStrictEqual([])
  })

  it('prints one console line when it forces a Boot', () => {
    const harness = withListOpen()
    sendEvent(harness, FUTURE_SEQ, [], [])
    expect(harness.ports.console.printed).toStrictEqual(['[omk_ui] page rebooted: its stack snapshot could not be reconciled'])
  })

  it('forces at most one Boot per second, however many unreconcilable events arrive', () => {
    const harness = withListOpen()
    sendEvent(harness, FUTURE_SEQ, [], [])
    sendEvent(harness, FUTURE_SEQ, [], [])
    sendEvent(harness, FUTURE_SEQ, [], [])
    expect(harness.ports.nui.boots).toHaveLength(TWO_BOOTS)
    harness.ports.clock.advance(FORCED_BOOT_INTERVAL_MS)
    sendEvent(harness, FUTURE_SEQ, [], [])
    expect(harness.ports.nui.boots).toHaveLength(THREE_BOOTS)
  })

  it('tells the owner of a panel it closed before the forced Boot, once', () => {
    const harness = withListOpen()
    handleContractCall(harness.context, KitExport.ClosePanel, FixtureOwner.Whitelist, [LIST_PANEL.id])
    sendEvent(harness, FUTURE_SEQ, [], [])
    expect(harness.ports.nui.boots).toHaveLength(TWO_BOOTS)
    expect(harness.ports.replies.attempts.map((attempt) => attempt.reply)).toMatchObject([{ kind: ReplyKind.PanelClosed, panelId: LIST_PANEL.id, reason: CloseReason.ClosedByOwner }])
  })

  it('ignores an event the page sent before a Boot of a page that was already ready, replies included', () => {
    const harness = withListOpen()
    const openedSeq = harness.store.read().registry.commandSeq
    harness.ports.clock.advance(READY_INTERVAL_MS)
    receiveReady(harness.context)
    sendEvent(harness, openedSeq, [LIST_ENTRY], [backFromList])
    expect(harness.ports.nui.boots.map((boot) => boot.message.commandSeq)).toStrictEqual([0, openedSeq + 1])
    expect(harness.ports.nui.boots).toHaveLength(TWO_BOOTS)
    expect(harness.ports.replies.attempts).toStrictEqual([])
  })

  it('ignores a snapshot older than the last Boot without booting again', () => {
    const harness = withListOpen()
    sendEvent(harness, FUTURE_SEQ, [], [])
    handleContractCall(harness.context, KitExport.ClosePanel, FixtureOwner.Whitelist, [LIST_PANEL.id])
    sendEvent(harness, 0, [LIST_ENTRY], [])
    expect(harness.ports.nui.boots).toHaveLength(TWO_BOOTS)
  })

  it('settles a confirmation answered by the player', () => {
    const harness = createReadyHarness()
    handleContractCall(harness.context, KitExport.Confirm, FixtureOwner.Whitelist, [REMOVE_CONFIRM])
    sendEvent(harness, 1, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_REPLIES[ReplyKind.ConfirmAnswered] }])
    expect(harness.store.read().registry.confirms).toStrictEqual([])
  })
})

describe('gate transitions from the page', () => {
  it('starts the cooldown when Back closes the root panel', () => {
    const harness = withListOpen()
    sendEvent(harness, 1, [], [backFromList])
    expect(blockerFor(harness, FixtureOwner.Garage)).toBe(OpenBlocker.Cooldown)
  })

  it('starts the cooldown on CloseAll', () => {
    const harness = withListOpen()
    sendEvent(harness, 1, [], [{ owner: FixtureOwner.Whitelist, reply: { kind: ReplyKind.PanelClosed, panelId: OWNED_LIST_PANEL.panel.id, reason: CloseReason.CloseAll } }])
    expect(blockerFor(harness, FixtureOwner.Garage)).toBe(OpenBlocker.Cooldown)
  })

  it('does not start the cooldown when the administration closed everything', () => {
    const harness = withListOpen()
    harness.store.write({ ...harness.store.read(), mode: UiMode.Panels })
    closeEverything(harness.context)
    sendEvent(harness, harness.store.read().registry.commandSeq, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_CLOSED_BY_CLOSE_ALL }])
    expect(blockerFor(harness, FixtureOwner.Garage)).toBeNull()
  })

  it('starts the cooldown on a later CloseAll of the player, once the administration close was answered', () => {
    const harness = withListOpen()
    harness.store.write({ ...harness.store.read(), mode: UiMode.Panels })
    closeEverything(harness.context)
    const closeSeq = harness.store.read().registry.commandSeq
    sendEvent(harness, closeSeq, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_CLOSED_BY_CLOSE_ALL }])
    sendEvent(harness, closeSeq, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_CLOSED_BY_CLOSE_ALL }])
    expect(blockerFor(harness, FixtureOwner.Garage)).toBe(OpenBlocker.Cooldown)
  })

  it('still starts the cooldown on a CloseAll the page sent before it applied the administration close', () => {
    const harness = withListOpen()
    harness.store.write({ ...harness.store.read(), mode: UiMode.Panels })
    closeEverything(harness.context)
    sendEvent(harness, 1, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_CLOSED_BY_CLOSE_ALL }])
    expect(blockerFor(harness, FixtureOwner.Garage)).toBe(OpenBlocker.Cooldown)
  })

  it('reads the answer to an administration close as the cooldown of the player when the page message that opens a surface comes first (known limit, t7b M1)', () => {
    const harness = withListOpen()
    harness.store.write({ ...harness.store.read(), mode: UiMode.Panels })
    closeEverything(harness.context)
    const closeSeq = harness.store.read().registry.commandSeq
    receivePageMessage(harness.context, FromPage.ModeChanged, withToken(harness, { mode: UiMode.Idle }))
    receivePageMessage(harness.context, FromPage.ModeChanged, withToken(harness, { mode: UiMode.Panels }))
    sendEvent(harness, closeSeq, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_CLOSED_BY_CLOSE_ALL }])
    expect(harness.context.bookkeeping.read().administrationCloseSeq).toBeNull()
    expect(blockerFor(harness, FixtureOwner.Garage)).toBe(OpenBlocker.Cooldown)
  })

  it('reads the administration close without disarming it: only the event that answers it does', () => {
    const harness = withListOpen()
    harness.store.write({ ...harness.store.read(), mode: UiMode.Panels })
    closeEverything(harness.context)
    const answer = { appliedCommandSeq: harness.store.read().registry.commandSeq, entries: [] }
    expect(isAdministrationClose(harness.context, answer)).toBe(true)
    expect(isAdministrationClose(harness.context, answer)).toBe(true)
    expect(harness.context.bookkeeping.read().administrationCloseSeq).not.toBeNull()
    sendEvent(harness, answer.appliedCommandSeq, [], [{ owner: FixtureOwner.Whitelist, reply: PAGE_CLOSED_BY_CLOSE_ALL }])
    expect(harness.context.bookkeeping.read().administrationCloseSeq).toBeNull()
    expect(isAdministrationClose(harness.context, answer)).toBe(false)
  })

  it('writes the held-back count of the last refused series when a surface opens, so that it is not lost', () => {
    const harness = createReadyHarness()
    Array.from({ length: THREE_REFUSALS }).forEach(() => traceOpenRefused(harness.ports, harness.store, { reason: OpenBlocker.Cooldown }))
    receivePageMessage(harness.context, FromPage.ModeChanged, withToken(harness, { mode: UiMode.Panels }))
    expect(tracedOfKind(harness, ReportKind.OpenRefused).map((line) => line.data)).toStrictEqual([{ reason: OpenBlocker.Cooldown }, { reason: OpenBlocker.Cooldown, repeats: THREE_REFUSALS - 1 }])
    expect(harness.store.read().trace.refusalSeries).toBeNull()
  })

  it('disarms an administration close the page never answered with a stack, when the next surface opens', () => {
    const harness = withListOpen()
    harness.store.write({ ...harness.store.read(), mode: UiMode.Panels })
    closeEverything(harness.context)
    receivePageMessage(harness.context, FromPage.ModeChanged, withToken(harness, { mode: UiMode.Idle }))
    receivePageMessage(harness.context, FromPage.ModeChanged, withToken(harness, { mode: UiMode.Panels }))
    handleContractCall(harness.context, KitExport.OpenPanel, FixtureOwner.Whitelist, [LIST_PANEL])
    sendEvent(harness, harness.store.read().registry.commandSeq, [], [backFromList])
    expect(blockerFor(harness, FixtureOwner.Garage)).toBe(OpenBlocker.Cooldown)
  })

  it('does not start the cooldown when Back only pops a sub-panel', () => {
    const harness = withListOpen()
    sendEvent(harness, 1, [LIST_ENTRY], [{ owner: FixtureOwner.Whitelist, reply: { ...PAGE_REPLIES[ReplyKind.PanelClosed], panelId: 'whitelist/add' } }])
    expect(blockerFor(harness, FixtureOwner.Garage)).toBeNull()
  })

  it('reserves the interface for the resource chosen in the radial', () => {
    const harness = withListOpen()
    sendEvent(harness, 1, [], [{ owner: FixtureOwner.Whitelist, reply: { ...PAGE_REPLIES[ReplyKind.PanelClosed], reason: CloseReason.RadialSelection } }, radialSelection])
    expect(blockerFor(harness, FixtureOwner.Whitelist)).toBe(OpenBlocker.Reserved)
    expect(blockerFor(harness, FixtureOwner.Garage)).toBeNull()
  })

  it('lets the chosen resource open right away', () => {
    const harness = createReadyHarness()
    sendEvent(harness, 0, [], [radialSelection])
    handleContractCall(harness.context, KitExport.OpenPanel, FixtureOwner.Garage, [LIST_PANEL])
    expect(harness.ports.nui.sentOfType(ToPage.OpenPanel)).toHaveLength(1)
    expect(harness.store.read().gate.reservedFor).toBeNull()
  })
})
