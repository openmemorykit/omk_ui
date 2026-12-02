import { ToPage, type ToPageMessage } from '../../../protocol/to-page'
import { describeError, HostWarning, type Warn } from './host-warning'
import { MessageDecision, type OriginCounters } from './origin-counters'
import type { ReadType } from './origin-journal'

export const SESSION_TOKEN_KEY = 'sessionToken'
export const SESSION_TOKEN_MAX_LENGTH = 128

const TYPE_KEY = 'type'
const TO_PAGE_TYPES: ReadonlySet<unknown> = new Set(Object.values(ToPage))

type PlainRecord = Readonly<Record<string, unknown>>
type Listener = (message: ToPageMessage) => void
export interface Registration { readonly listener: Listener }
interface ReadMessage { readonly message: ToPageMessage; readonly token: string | null }

function isPlainObject(value: unknown): value is PlainRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function ownValue(record: PlainRecord, key: string): unknown {
  return Object.getOwnPropertyDescriptor(record, key)?.value
}

function isSessionToken(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= SESSION_TOKEN_MAX_LENGTH
}

function withoutToken(record: PlainRecord): PlainRecord {
  if (!Object.hasOwn(record, SESSION_TOKEN_KEY)) return record
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== SESSION_TOKEN_KEY))
}

function readMessage(data: unknown, warn: Warn): ReadMessage | null {
  if (!isPlainObject(data)) return null
  const type = ownValue(data, TYPE_KEY)
  if (!TO_PAGE_TYPES.has(type)) return null
  const stripped = (): ToPageMessage => withoutToken(data) as unknown as ToPageMessage
  if (type !== ToPage.Boot) return { message: stripped(), token: null }
  const token = ownValue(data, SESSION_TOKEN_KEY)
  if (isSessionToken(token)) return { message: stripped(), token }
  warn(HostWarning.BootRefused, 'boot without a valid session token')
  return null
}

function notify(registrations: ReadonlySet<Registration>, message: ToPageMessage, warn: Warn): void {
  for (const { listener } of [...registrations]) {
    try {
      listener(message)
    } catch (error) {
      warn(HostWarning.ListenerFailed, `${message.type}: ${describeError(error)}`)
    }
  }
}

function attempt(warn: Warn, kind: HostWarning, action: () => void): void {
  try {
    action()
  } catch (error) {
    warn(kind, describeError(error))
  }
}

function readOrRefuse(event: MessageEvent<unknown>, warn: Warn): ReadMessage | null {
  try {
    return readMessage(event.data, warn)
  } catch (error) {
    warn(HostWarning.MessageUnreadable, describeError(error))
    return null
  }
}

export function createMessageHandler(journal: (event: MessageEvent<unknown>, readType: ReadType) => void, counters: OriginCounters, adoptToken: (token: string) => void, registrations: ReadonlySet<Registration>, warn: Warn): (event: MessageEvent<unknown>) => void {
  return (event) => {
    const read = readOrRefuse(event, warn)
    attempt(warn, HostWarning.OriginJournalFailed, () => journal(event, read?.message.type ?? null))
    attempt(warn, HostWarning.OriginCountFailed, () => counters.count(event, read === null ? MessageDecision.Refused : MessageDecision.Accepted))
    if (read === null) return
    attempt(warn, HostWarning.MessageUnreadable, () => {
      if (read.token !== null) adoptToken(read.token)
      notify(registrations, read.message, warn)
    })
  }
}
