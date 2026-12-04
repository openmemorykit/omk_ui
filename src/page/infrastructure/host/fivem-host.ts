import type { HostBridge } from '../../application/ports'
import { FromPage, type FromPageMessage } from '../../../protocol/from-page'
import { PAGE_ORIGINS_FIELD } from '../../../protocol/origin-counts'
import { describeError, HostWarning, type Warn } from './host-warning'
import { createMessageHandler, SESSION_TOKEN_KEY, type Registration } from './message-handler'
import { createPendingErrors, type PendingErrors } from './pending-errors'
import { createOriginCounters, type OriginCounters } from './origin-counters'
import { createOriginJournal, ORIGIN_PENDING_MAX, type OriginReport } from './origin-journal'

export { HostWarning } from './host-warning'
export { SESSION_TOKEN_KEY, SESSION_TOKEN_MAX_LENGTH } from './message-handler'

export const WARNING_INTERVAL_MS = 60_000
export const READY_RETRY_DELAY_MS = 2_000
export const READY_MAX_RETRIES = 5
export const PENDING_PAGE_ERRORS_MAX = 10

const MESSAGE_EVENT = 'message'
const POST_METHOD = 'POST'
const JSON_CONTENT_TYPE = 'application/json; charset=UTF-8'
const LINE_PREFIX = '[omk_ui] host'
const DETAIL_MAX_LENGTH = 200
const REDACTED = '<session token>'
const FROM_PAGE_TYPES: ReadonlySet<unknown> = new Set(Object.values(FromPage))

type PlainRecord = Readonly<Record<string, unknown>>
type Poster = (type: FromPage, body: PlainRecord, onFailure?: () => void) => void
type TokenReader = () => string | null
interface GateEntry { readonly lastAt: number; readonly suppressed: number }

function suppressedSuffix(entry: GateEntry | undefined): string {
  return entry !== undefined && entry.suppressed > 0 ? ` (${entry.suppressed} more since the last line)` : ''
}

function createWarningGate(now: () => number, warn: (line: string) => void, currentToken: TokenReader): Warn {
  const entries = new Map<HostWarning, GateEntry>()
  return (kind, detail) => {
    const at = now()
    const entry = entries.get(kind)
    if (entry !== undefined && at - entry.lastAt < WARNING_INTERVAL_MS) {
      entries.set(kind, { ...entry, suppressed: entry.suppressed + 1 })
      return
    }
    entries.set(kind, { lastAt: at, suppressed: 0 })
    const token = currentToken()
    const redacted = token === null ? detail : detail.split(token).join(REDACTED)
    try {
      warn(`${LINE_PREFIX} ${kind}: ${redacted.slice(0, DETAIL_MAX_LENGTH)}${suppressedSuffix(entry)}`)
    } catch {
      return
    }
  }
}

function refused(response: Response): boolean {
  try {
    return !response.ok
  } catch {
    return false
  }
}

function createPoster(resourceName: string, post: typeof fetch, warn: Warn): Poster {
  return (type, body, onFailure = () => undefined) => {
    const fail = (error: unknown): void => {
      warn(HostWarning.CallbackFailed, `${type}: ${describeError(error)}`)
      onFailure()
    }
    const answered = (response: Response): void => {
      if (refused(response)) fail(new Error(`status ${String(response.status)}`))
    }
    try {
      const request: RequestInit = { method: POST_METHOD, headers: { 'Content-Type': JSON_CONTENT_TYPE }, body: JSON.stringify(body) }
      void Promise.resolve(post(`https://${resourceName}/${type}`, request)).then(answered, fail)
    } catch (error) {
      fail(error)
    }
  }
}

function keepUntilBoot(message: FromPageMessage, pending: PendingErrors, warn: Warn): void {
  if (message.type === FromPage.PageError) warn(HostWarning.QueuedBeforeBoot, message.message)
  if (!pending.add(message)) warn(HostWarning.PendingDropped, `queue of ${String(PENDING_PAGE_ERRORS_MAX)} page errors is full`)
}

function withOriginCounts(counters: OriginCounters, message: FromPageMessage): FromPageMessage {
  return message.type === FromPage.Snapshot ? { ...message, snapshot: { ...message.snapshot, [PAGE_ORIGINS_FIELD]: counters.read() } } : message
}

function createSender(currentToken: TokenReader, poster: Poster, ready: () => void, pending: PendingErrors, counters: OriginCounters, warn: Warn): (message: FromPageMessage) => void {
  return (message) => {
    const { type } = message
    if (!FROM_PAGE_TYPES.has(type)) return warn(HostWarning.UnknownCallback, 'message type outside FromPage')
    if (type === FromPage.Ready) return ready()
    const token = currentToken()
    if (token === null) return type === FromPage.PageError ? keepUntilBoot(message, pending, warn) : warn(HostWarning.SendWithoutToken, type)
    poster(type, { ...withOriginCounts(counters, message), [SESSION_TOKEN_KEY]: token })
  }
}

interface ReadyRetry {
  readonly send: () => void
  readonly stop: () => void
  readonly reset: () => void
}

function createReadyRetry(win: Window, poster: Poster, shouldRetry: () => boolean): ReadyRetry {
  let retries = 0
  let timer: number | null = null
  const stop = (): void => {
    if (timer !== null) win.clearTimeout(timer)
    timer = null
  }
  function send(): void {
    poster(FromPage.Ready, { type: FromPage.Ready }, retryLater)
  }
  function retryLater(): void {
    if (timer !== null || retries >= READY_MAX_RETRIES || !shouldRetry()) return
    retries += 1
    timer = win.setTimeout(() => {
      timer = null
      if (shouldRetry()) send()
    }, READY_RETRY_DELAY_MS)
  }
  return { send, stop, reset: () => void (retries = 0) }
}

function createOriginReporter(currentToken: TokenReader, send: (message: FromPageMessage) => void, pendingOrigins: PendingErrors, warn: Warn): OriginReport {
  return (message) => {
    if (currentToken() !== null) {
      send(message)
      return true
    }
    const queued = pendingOrigins.add(message)
    if (!queued) warn(HostWarning.OriginPendingDropped, `queue of ${String(ORIGIN_PENDING_MAX)} origin entries is full`)
    return queued
  }
}

export function createFivemHost(win: Window, resourceName: string, post: typeof fetch, warn: (line: string) => void): HostBridge {
  let token: string | null = null
  const currentToken = (): string | null => token
  const gate = createWarningGate(() => win.performance.now(), warn, currentToken)
  const poster = createPoster(resourceName, post, gate)
  const registrations = new Set<Registration>()
  const retry = createReadyRetry(win, poster, () => token === null && registrations.size > 0)
  const pending = createPendingErrors((message) => send(message), PENDING_PAGE_ERRORS_MAX)
  const pendingOrigins = createPendingErrors((message) => send(message), ORIGIN_PENDING_MAX)
  const counters = createOriginCounters(win)
  const send = createSender(currentToken, poster, retry.send, pending, counters, gate)
  const adoptToken = (next: string): void => {
    token = next
    pending.flush()
    pendingOrigins.flush()
  }
  const reportOrigin = createOriginReporter(currentToken, send, pendingOrigins, gate)
  const onMessage = createMessageHandler(createOriginJournal(win, reportOrigin), counters, adoptToken, registrations, gate)
  return {
    send,
    listen(listener) {
      const registration: Registration = { listener }
      registrations.add(registration)
      if (registrations.size === 1) {
        win.addEventListener(MESSAGE_EVENT, onMessage)
        retry.reset()
        send({ type: FromPage.Ready })
      }
      return () => {
        if (!registrations.delete(registration) || registrations.size > 0) return
        retry.stop()
        win.removeEventListener(MESSAGE_EVENT, onMessage)
      }
    },
  }
}
