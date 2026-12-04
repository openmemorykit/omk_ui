import { CloseReason } from '@openmemorykit/ui/contract'
import { ToPage } from '../../protocol/to-page'
import { ReportKind } from '../../shared/report/report-kind'
import type { RegistryState } from '../domain/owner-registry'
import { buildBootMessage } from './boot-message'
import { printLimitedLine } from './limited-console'
import { deliverReplies, panelClosedReply } from './owner-replies'
import { panelsLostByPage, panelsShownByBoot } from './panels-on-page'
import { freshToken } from './page-token'
import type { PageLink } from './session-state'
import { ONE_LINE_PER_MINUTE_MS, traceLine } from './trace'
import { updateBookkeeping, type UseCaseContext } from './use-case-context'

export const READY_INTERVAL_MS = 1000
export const FORCED_BOOT_INTERVAL_MS = 1000
const FORCED_BOOT_KEY = 'forcedBoot'
const FORCED_BOOT_LINE = 'page rebooted: its stack snapshot could not be reconciled'
const FIRST_READY = 1

function isTooSoon(link: PageLink, now: number): boolean {
  return link.lastReadyAt !== null && now - link.lastReadyAt < READY_INTERVAL_MS
}

function closePanelsLostByPage(context: UseCaseContext): void {
  const lost = panelsLostByPage(context.bookkeeping.read().panelsOnPage, context.store.read().registry)
  deliverReplies(context, [...lost].reverse().map(({ owner, panelId }) => panelClosedReply(owner, panelId, CloseReason.ClosedByOwner)))
}

function bootSeqPassingInFlightCommands(registry: RegistryState, pageWasReady: boolean): number {
  return pageWasReady ? registry.commandSeq + 1 : registry.commandSeq
}

function bootPage(context: UseCaseContext, token: string, readyAt: number): void {
  const { ports, store } = context
  const session = store.read()
  const registry = { ...session.registry, unapplied: [], commandSeq: bootSeqPassingInFlightCommands(session.registry, session.link.ready) }
  const queued = session.link.queuedNotifications
  const link: PageLink = { ...session.link, ready: true, token, lastReadyAt: readyAt, unackedSince: null, lastAckSeq: session.link.intentSeq, queuedNotifications: [] }
  store.write({ ...session, registry, link })
  updateBookkeeping(context, { panelsOnPage: panelsShownByBoot(registry), bootCommandSeq: registry.commandSeq, administrationCloseSeq: null })
  ports.nui.sendBoot(buildBootMessage(ports, registry), token)
  queued.forEach((notification) => ports.nui.send({ type: ToPage.Notify, notification }))
}

function closeLostPanelsThenBoot(context: UseCaseContext, token: string, readyAt: number): void {
  if (context.store.read().link.ready) closePanelsLostByPage(context)
  bootPage(context, token, readyAt)
}

function sendModalityAgain(context: UseCaseContext): void {
  const { modality, walking } = context.store.read()
  context.ports.nui.send({ type: ToPage.Modality, modality, walking })
}

export function receiveReady(context: UseCaseContext): void {
  const { ports, store } = context
  const now = ports.clock.now()
  const { link } = store.read()
  if (isTooSoon(link, now)) return
  const readyCount = context.bookkeeping.read().readyCount + 1
  updateBookkeeping(context, { readyCount })
  const isReload = readyCount > FIRST_READY
  if (isReload) traceLine(ports, store, { at: now, kind: ReportKind.PageReloaded, data: { readyCount } })
  closeLostPanelsThenBoot(context, freshToken(ports.random, readyCount), now)
  if (isReload) sendModalityAgain(context)
  if (readyCount === FIRST_READY) ports.events.emitReady()
}

function isForcedBootTooSoon(context: UseCaseContext, now: number): boolean {
  const { lastForcedBootAt } = context.bookkeeping.read()
  return lastForcedBootAt !== null && now - lastForcedBootAt < FORCED_BOOT_INTERVAL_MS
}

export function forceBoot(context: UseCaseContext): void {
  const { token, lastReadyAt } = context.store.read().link
  const now = context.ports.clock.now()
  if (token === null || lastReadyAt === null || isForcedBootTooSoon(context, now)) return
  updateBookkeeping(context, { lastForcedBootAt: now })
  printLimitedLine(context, FORCED_BOOT_KEY, ONE_LINE_PER_MINUTE_MS, FORCED_BOOT_LINE)
  closeLostPanelsThenBoot(context, token, lastReadyAt)
}
