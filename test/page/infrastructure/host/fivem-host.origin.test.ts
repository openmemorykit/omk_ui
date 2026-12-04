import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HostWarning, PENDING_PAGE_ERRORS_MAX, SESSION_TOKEN_KEY } from '../../../../src/page/infrastructure/host/fivem-host'
import { UNREADABLE_ORIGIN } from '../../../../src/page/infrastructure/host/message-origin'
import { ORIGIN_JOURNAL_MAX, ORIGIN_PENDING_MAX } from '../../../../src/page/infrastructure/host/origin-journal'
import { FromPage, type FromPageMessage } from '../../../../src/protocol/from-page'
import { MESSAGE_ORIGIN_MAX_LENGTH, MessageSource } from '../../../../src/protocol/message-origin-vocabulary'
import { OriginCountField, PAGE_ORIGINS_FIELD } from '../../../../src/protocol/origin-counts'
import { ToPage } from '../../../../src/protocol/to-page'
import { PageTraceKind } from '../../../../src/shared/report/page-trace-kind'
import { TO_PAGE_SAMPLES } from '../../../fixtures/messages'
import { bootWith, createHarness, RESOURCE_NAME, TOKEN, type Harness } from './fivem-host-harness'

const OWN_ORIGIN = 'https://cfx-nui-omk_ui'
const OTHER_ORIGIN = 'https://elsewhere.example'
const UNKNOWN_ORIGIN = 'unknown'
const PAGE_ERROR_URL = `https://${RESOURCE_NAME}/${FromPage.PageError}`
const TRACE_URL = `https://${RESOURCE_NAME}/${FromPage.Trace}`
const SNAPSHOT_URL = `https://${RESOURCE_NAME}/${FromPage.Snapshot}`
const STRANGER = {} as MessageEventSource
const LONG_ORIGIN = 1_000
const EXTRA_ORIGINS = 5
const REQUEST_ID = 4
const NONE_LOST = 0

interface OriginEntry { readonly origin: string; readonly source: MessageSource; readonly lost: number }

let harness: Harness

beforeEach(() => {
  harness = createHarness()
  harness.attach()
  harness.post.mockClear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

function arrive(init: MessageEventInit, data: unknown = TO_PAGE_SAMPLES[ToPage.Modality]): void {
  window.dispatchEvent(new MessageEvent('message', { data, ...init }))
}

function bootFromOwnOrigin(): void {
  arrive({ origin: OWN_ORIGIN, source: window }, bootWith(TOKEN))
}

function arriveFromOrigins(prefix: string, count: number): void {
  for (let position = 0; position < count; position += 1) arrive({ origin: `https://${prefix}-${String(position)}.example`, source: window })
}

const entry = (origin: string, source: MessageSource, lost = NONE_LOST): OriginEntry => ({ origin, source, lost })

function journal(): readonly OriginEntry[] {
  return harness.calls()
    .filter((call) => call.url === TRACE_URL && (call.body as { kind: unknown }).kind === PageTraceKind.MessageOrigin)
    .map((call) => (call.body as { data: OriginEntry }).data)
}

function pageErrors(): readonly unknown[] {
  return harness.calls().filter((call) => call.url === PAGE_ERROR_URL).map((call) => call.body)
}

function pairsInSnapshot(): readonly unknown[] {
  harness.host.send({ type: FromPage.Snapshot, requestId: REQUEST_ID, snapshot: {} })
  const call = harness.calls().find((posted) => posted.url === SNAPSHOT_URL)
  const origins = (call?.body as { snapshot: Record<string, Record<string, unknown>> }).snapshot[PAGE_ORIGINS_FIELD]
  return origins?.[OriginCountField.Pairs] as readonly unknown[]
}

describe('journal of the origin of the incoming messages: a trace, not a page error', () => {
  it('sends the origin of the first message as a messageOrigin trace once the boot brings the token, and never as a page error', () => {
    arrive({ origin: OWN_ORIGIN, source: window })
    expect(harness.post).not.toHaveBeenCalled()
    bootFromOwnOrigin()
    expect(harness.calls().find((call) => call.url === TRACE_URL)?.body).toStrictEqual({
      type: FromPage.Trace,
      kind: PageTraceKind.MessageOrigin,
      data: entry(OWN_ORIGIN, MessageSource.Self),
      [SESSION_TOKEN_KEY]: TOKEN,
    })
    expect(pageErrors()).toStrictEqual([])
  })

  it('records a pair once, and a new origin or a new source as a new entry', () => {
    bootFromOwnOrigin()
    harness.post.mockClear()
    arrive({ origin: OWN_ORIGIN, source: window })
    arrive({ origin: OTHER_ORIGIN, source: window })
    arrive({ origin: OTHER_ORIGIN, source: window })
    arrive({ origin: OWN_ORIGIN, source: null })
    arrive({ origin: OWN_ORIGIN, source: STRANGER })
    expect(journal()).toStrictEqual([entry(OTHER_ORIGIN, MessageSource.Self), entry(OWN_ORIGIN, MessageSource.None), entry(OWN_ORIGIN, MessageSource.Other)])
  })

  it('filters nothing: a well-formed message from a foreign window is delivered, counted and journaled', () => {
    bootFromOwnOrigin()
    harness.post.mockClear()
    arrive({ origin: OTHER_ORIGIN, source: STRANGER })
    expect(harness.received).toEqual([TO_PAGE_SAMPLES[ToPage.Boot], TO_PAGE_SAMPLES[ToPage.Modality]])
    expect(journal()).toStrictEqual([entry(OTHER_ORIGIN, MessageSource.Other)])
    expect(pairsInSnapshot()).toContainEqual({ [OriginCountField.Origin]: OTHER_ORIGIN, [OriginCountField.Source]: MessageSource.Other, [OriginCountField.Accepted]: 1, [OriginCountField.Refused]: 0 })
  })

  it('records the origin of a message the page refuses by its form, without its content', () => {
    bootFromOwnOrigin()
    harness.post.mockClear()
    arrive({ origin: OTHER_ORIGIN, source: STRANGER }, { type: 'secret-content' })
    expect(journal()).toStrictEqual([entry(OTHER_ORIGIN, MessageSource.Other)])
    expect(JSON.stringify(harness.calls())).not.toContain('secret-content')
  })

  it('writes a missing origin as unknown and cuts a long one to the bound of the trace', () => {
    bootFromOwnOrigin()
    harness.post.mockClear()
    arrive({ origin: '', source: window })
    arrive({ origin: `https://${'a'.repeat(LONG_ORIGIN)}`, source: window })
    expect(journal()[0]).toStrictEqual(entry(UNKNOWN_ORIGIN, MessageSource.Self))
    expect(journal()[1]?.origin).toHaveLength(MESSAGE_ORIGIN_MAX_LENGTH)
  })

  it('writes an origin it cannot read as such', () => {
    bootFromOwnOrigin()
    harness.post.mockClear()
    const hostile = new MessageEvent('message', { data: {}, source: window })
    Object.defineProperty(hostile, 'origin', { get: () => { throw new Error('denied') } })
    window.dispatchEvent(hostile)
    expect(journal()).toStrictEqual([entry(UNREADABLE_ORIGIN, MessageSource.Self)])
  })
})

describe('journal of the origin of the incoming messages: bounds', () => {
  it('sends at most eight entries per page load, so that a hostile window cannot flood the journal', () => {
    bootFromOwnOrigin()
    arriveFromOrigins('late', ORIGIN_JOURNAL_MAX + EXTRA_ORIGINS)
    expect(journal()).toHaveLength(ORIGIN_JOURNAL_MAX)
  })

  it('does not let the origin entries push out a real error raised before the boot', () => {
    const error: FromPageMessage = { type: FromPage.PageError, message: 'startup failure', stack: '' }
    arriveFromOrigins('early', PENDING_PAGE_ERRORS_MAX)
    harness.host.send(error)
    bootFromOwnOrigin()
    expect(pageErrors()).toStrictEqual([{ ...error, [SESSION_TOKEN_KEY]: TOKEN }])
    expect(journal()).toHaveLength(ORIGIN_PENDING_MAX)
  })

  it('counts the origin entries lost while the queue before the boot is full, and carries the count in the next entry', () => {
    const lost = 2
    arriveFromOrigins('early', ORIGIN_PENDING_MAX + lost)
    bootFromOwnOrigin()
    harness.post.mockClear()
    arrive({ origin: OTHER_ORIGIN, source: window })
    expect(journal()).toStrictEqual([entry(OTHER_ORIGIN, MessageSource.Self, lost + 1)])
  })

  it('warns about the origin entries lost even when the token never arrives', () => {
    arriveFromOrigins('early', ORIGIN_PENDING_MAX + EXTRA_ORIGINS)
    const warned = harness.warnings.filter((line) => line.includes(HostWarning.OriginPendingDropped))
    expect(warned).toHaveLength(1)
    expect(warned[0]).toContain(`queue of ${String(ORIGIN_PENDING_MAX)} origin entries is full`)
  })

  it('still reads the message when the journal throws', () => {
    const hostile = new MessageEvent('message', { data: TO_PAGE_SAMPLES[ToPage.Modality] })
    Object.defineProperty(hostile, 'source', { get: () => { throw new Error('denied') } })
    window.dispatchEvent(hostile)
    expect(harness.received).toEqual([TO_PAGE_SAMPLES[ToPage.Modality]])
  })

  it('warns when the journal itself fails, instead of losing the entry without a trace', () => {
    const hostile = new MessageEvent('message', { data: {} })
    Object.defineProperty(hostile, 'source', { get: () => { throw new Error('denied') } })
    window.dispatchEvent(hostile)
    expect(harness.warnings.some((line) => line.includes(HostWarning.OriginJournalFailed))).toBe(true)
  })
})
