import { hasOwnKey, isRecord } from '@openmemorykit/core/shared'
import { CloseReason } from '@openmemorykit/ui/contract'
import type { FromPage } from '../../protocol/from-page'
import { ToPage } from '../../protocol/to-page'
import { ReportKind } from '../../shared/report/report-kind'
import { buildBootMessage } from './boot-message'
import type { RegistryState } from '../domain/owner-registry'
import { printLimitedLine } from './limited-console'
import { deliverReplies, panelClosedReply } from './owner-replies'
import { panelsLostByPage, panelsShownByBoot } from './panels-on-page'
import type { RandomSource } from './ports'
import type { PageLink } from './session-state'
import { ONE_LINE_PER_MINUTE_MS, traceLimited, traceLine } from './trace'
import { updateBookkeeping, type UseCaseContext } from './use-case-context'

export const READY_INTERVAL_MS = 1000
export const FORCED_BOOT_INTERVAL_MS = 1000
const FORCED_BOOT_KEY = 'forcedBoot'
const FORCED_BOOT_LINE = 'page rebooted: its stack snapshot could not be reconciled'
export const SESSION_TOKEN_FIELD = 'sessionToken'
const TOKEN_RADIX = 36
const TOKEN_DRAWS = 3
const TOKEN_SEPARATOR = '.'
const FIRST_READY = 1

function tokenPart(random: RandomSource): string {
  return Math.floor(random.next() * Number.MAX_SAFE_INTEGER).toString(TOKEN_RADIX)
}

function freshToken(random: RandomSource, readyCount: number): string {
  const drawn = Array.from({ length: TOKEN_DRAWS }, () => tokenPart(random))
  return [readyCount.toString(TOKEN_RADIX), ...drawn].join(TOKEN_SEPARATOR)
}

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
  updateBookkeeping(context, { panelsOnPage: panelsShownByBoot(registry), bootCommandSeq: registry.commandSeq })
  ports.nui.sendBoot(buildBootMessage(ports, registry), token)
  queued.forEach((notification) => ports.nui.send({ type: ToPage.Notify, notification }))
}

function closeLostPanelsThenBoot(context: UseCaseContext, token: string, readyAt: number): void {
  if (context.store.read().link.ready) closePanelsLostByPage(context)
  bootPage(context, token, readyAt)
}

export function receiveReady(context: UseCaseContext): void {
  const { ports, store } = context
  const now = ports.clock.now()
  const { link } = store.read()
  if (isTooSoon(link, now)) return
  const readyCount = context.bookkeeping.read().readyCount + 1
  updateBookkeeping(context, { readyCount })
  if (readyCount > FIRST_READY) traceLine(ports, store, { at: now, kind: ReportKind.PageReloaded, data: { readyCount } })
  closeLostPanelsThenBoot(context, freshToken(ports.random, readyCount), now)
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

function carriesToken(body: unknown, token: string | null): boolean {
  return token !== null && isRecord(body) && hasOwnKey(body, SESSION_TOKEN_FIELD) && body[SESSION_TOKEN_FIELD] === token
}

export function isAuthenticPageCallback(context: UseCaseContext, call: FromPage, body: unknown): boolean {
  const { ports, store } = context
  if (carriesToken(body, store.read().link.token)) return true
  traceLimited(ports, store, { at: ports.clock.now(), kind: ReportKind.ForgedCall, data: { call } }, `${ReportKind.ForgedCall}:${call}`, ONE_LINE_PER_MINUTE_MS)
  return false
}
