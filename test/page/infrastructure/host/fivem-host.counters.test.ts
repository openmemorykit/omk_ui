import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HostWarning } from '../../../../src/page/infrastructure/host/fivem-host'
import { FromPage } from '../../../../src/protocol/from-page'
import { OriginCountField, PAGE_ORIGINS_FIELD } from '../../../../src/protocol/origin-counts'
import { ToPage } from '../../../../src/protocol/to-page'
import { TO_PAGE_SAMPLES } from '../../../fixtures/messages'
import { bootWith, createHarness, RESOURCE_NAME, TOKEN, type Harness } from './fivem-host-harness'

const OWN_ORIGIN = 'https://cfx-nui-omk_ui'
const OTHER_ORIGIN = 'https://elsewhere.example'
const SNAPSHOT_URL = `https://${RESOURCE_NAME}/${FromPage.Snapshot}`
const REQUEST_ID = 4
const BOOT_AND_MODALITY = 2
const STRANGER = {} as MessageEventSource

let harness: Harness

beforeEach(() => {
  harness = createHarness()
  harness.attach()
})

afterEach(() => {
  vi.restoreAllMocks()
})

function arrive(init: MessageEventInit, data: unknown = TO_PAGE_SAMPLES[ToPage.Modality]): void {
  window.dispatchEvent(new MessageEvent('message', { data, ...init }))
}

function pairsInSnapshot(): readonly unknown[] {
  harness.host.send({ type: FromPage.Snapshot, requestId: REQUEST_ID, snapshot: {} })
  const call = harness.calls().find((posted) => posted.url === SNAPSHOT_URL)
  const origins = (call?.body as { snapshot: Record<string, Record<string, unknown>> }).snapshot[PAGE_ORIGINS_FIELD]
  return origins?.[OriginCountField.Pairs] as readonly unknown[]
}

const pair = (origin: string, source: string, accepted: number, refused: number): Record<string, unknown> => ({
  [OriginCountField.Origin]: origin,
  [OriginCountField.Source]: source,
  [OriginCountField.Accepted]: accepted,
  [OriginCountField.Refused]: refused,
})

describe('counters of the origin of the incoming messages (D11)', () => {
  it('counts a message the page reads as accepted, from the origin and source it came with', () => {
    arrive({ origin: OWN_ORIGIN, source: window, data: bootWith(TOKEN) })
    arrive({ origin: OWN_ORIGIN, source: window })
    expect(pairsInSnapshot()).toStrictEqual([pair(OWN_ORIGIN, 'self', BOOT_AND_MODALITY, 0)])
  })

  it.each([
    ['not an object', 'not an object'],
    ['a type the page does not know', { type: 'unknown' }],
    ['a boot without a session token', bootWith(null)],
  ])('counts %s as refused by its form', (_name, data) => {
    arrive({ origin: OTHER_ORIGIN, source: STRANGER, data })
    arrive({ origin: OWN_ORIGIN, source: window, data: bootWith(TOKEN) })
    expect(pairsInSnapshot()).toStrictEqual([pair(OTHER_ORIGIN, 'other', 0, 1), pair(OWN_ORIGIN, 'self', 1, 0)])
  })

  it('counts a message whose data cannot be read as refused', () => {
    const hostile = new MessageEvent('message', { origin: OTHER_ORIGIN, source: window })
    Object.defineProperty(hostile, 'data', { get: () => { throw new Error('denied') } })
    window.dispatchEvent(hostile)
    arrive({ origin: OWN_ORIGIN, source: window, data: bootWith(TOKEN) })
    expect(pairsInSnapshot()).toStrictEqual([pair(OTHER_ORIGIN, 'self', 0, 1), pair(OWN_ORIGIN, 'self', 1, 0)])
  })

  it('filters nothing: a message from a foreign origin still reaches the page, and is counted', () => {
    arrive({ origin: OTHER_ORIGIN, source: STRANGER })
    arrive({ origin: OWN_ORIGIN, source: window, data: bootWith(TOKEN) })
    expect(harness.received).toEqual([TO_PAGE_SAMPLES[ToPage.Modality], TO_PAGE_SAMPLES[ToPage.Boot]])
    expect(pairsInSnapshot()).toStrictEqual([pair(OTHER_ORIGIN, 'other', 1, 0), pair(OWN_ORIGIN, 'self', 1, 0)])
  })

  it('adds the counters to the snapshot the page sends, next to its own state, and to no other message', () => {
    arrive({ origin: OWN_ORIGIN, source: window, data: bootWith(TOKEN) })
    harness.post.mockClear()
    harness.host.send({ type: FromPage.Snapshot, requestId: REQUEST_ID, snapshot: { mode: 'panels' } })
    harness.host.send({ type: FromPage.Ack, lastIntentSeq: 1 })
    const [snapshot, ack] = harness.calls()
    expect(snapshot?.body).toMatchObject({ requestId: REQUEST_ID, snapshot: { mode: 'panels', [PAGE_ORIGINS_FIELD]: { [OriginCountField.Pairs]: [pair(OWN_ORIGIN, 'self', 1, 0)] } } })
    expect(JSON.stringify(ack?.body)).not.toContain(PAGE_ORIGINS_FIELD)
  })

  it('warns when counting fails, and still hands the message to the page', () => {
    const hostile = new MessageEvent('message', { data: TO_PAGE_SAMPLES[ToPage.Modality] })
    Object.defineProperty(hostile, 'source', { get: () => { throw new Error('denied') } })
    window.dispatchEvent(hostile)
    expect(harness.warnings.some((line) => line.includes(HostWarning.OriginCountFailed))).toBe(true)
    expect(harness.received).toEqual([TO_PAGE_SAMPLES[ToPage.Modality]])
  })
})
