import { OpenBlocker } from '@openmemorykit/ui/contract'
import { afterEach, describe, expect, it } from 'vitest'
import { endRefusalSeries, traceOpenRefused } from '../../../src/client/application/open-refusal'
import { ONE_LINE_PER_MINUTE_MS } from '../../../src/client/application/trace'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { expectKeepInputNeverTurnedOn, linesOf, storeWith, watchedPorts } from './watched-ports'

const FIVE = 5
const FOUR_REPEATS = 4
const TWO_LINES = 2
const COOLDOWN = { reason: OpenBlocker.Cooldown } as const
const FADED = { reason: OpenBlocker.ScreenFaded } as const

afterEach(expectKeepInputNeverTurnedOn)

function refusedTimes(times: number, refusal: Parameters<typeof traceOpenRefused>[2], ports = watchedPorts(), store = storeWith()): { readonly ports: ReturnType<typeof watchedPorts>; readonly store: ReturnType<typeof storeWith> } {
  Array.from({ length: times }).forEach(() => traceOpenRefused(ports, store, refusal))
  return { ports, store }
}

const datas = (store: ReturnType<typeof storeWith>): readonly object[] => linesOf(store, ReportKind.OpenRefused).map((line) => line.data)

describe('traceOpenRefused', () => {
  it('traces the first of five identical refusals and holds back the four others', () => {
    const { store } = refusedTimes(FIVE, COOLDOWN)
    expect(datas(store)).toStrictEqual([COOLDOWN])
  })

  it('writes the four held back as a repeats count when a different refusal ends the series', () => {
    const { ports, store } = refusedTimes(FIVE, COOLDOWN)
    traceOpenRefused(ports, store, FADED)
    expect(datas(store)).toStrictEqual([COOLDOWN, { ...COOLDOWN, repeats: FOUR_REPEATS }, FADED])
  })

  it('writes the count to the journal once the minute has passed, then the new refusal, though it equals the first line', () => {
    const { ports, store } = refusedTimes(FIVE, COOLDOWN)
    ports.clock.advance(ONE_LINE_PER_MINUTE_MS)
    traceOpenRefused(ports, store, COOLDOWN)
    expect(datas(store)).toStrictEqual([COOLDOWN, { ...COOLDOWN, repeats: FOUR_REPEATS }, COOLDOWN])
  })

  it('sends the repeats line to the server while the journal is on', () => {
    const ports = watchedPorts()
    const store = storeWith({ trace: { ...storeWith().read().trace, active: true } })
    refusedTimes(FIVE, COOLDOWN, ports, store)
    traceOpenRefused(ports, store, FADED)
    expect(ports.server.reports.map((report) => report.data)).toStrictEqual([COOLDOWN, { ...COOLDOWN, repeats: FOUR_REPEATS }, FADED])
  })

  it('writes the held-back count of the last series when told the refusals have stopped, and starts no series after it', () => {
    const { ports, store } = refusedTimes(FIVE, COOLDOWN)
    endRefusalSeries(ports, store)
    expect(datas(store)).toStrictEqual([COOLDOWN, { ...COOLDOWN, repeats: FOUR_REPEATS }])
    expect(store.read().trace.refusalSeries).toBeNull()
    endRefusalSeries(ports, store)
    expect(datas(store)).toHaveLength(TWO_LINES)
  })

  it('traces an alternation A, B, A in full, as it was before the count', () => {
    const ports = watchedPorts()
    const store = storeWith()
    ;[COOLDOWN, FADED, COOLDOWN].forEach((refusal) => traceOpenRefused(ports, store, refusal))
    expect(datas(store)).toStrictEqual([COOLDOWN, FADED, COOLDOWN])
  })

  it('writes no repeats line for a refusal that was not repeated', () => {
    const { ports, store } = refusedTimes(1, COOLDOWN)
    traceOpenRefused(ports, store, FADED)
    expect(datas(store)).toStrictEqual([COOLDOWN, FADED])
  })

  it('keeps the refusals of two owners apart', () => {
    const ports = watchedPorts()
    const store = storeWith()
    ;[{ ...COOLDOWN, owner: 'garage' }, { ...COOLDOWN, owner: 'phone' }, { ...COOLDOWN, owner: 'garage' }].forEach((refusal) => traceOpenRefused(ports, store, refusal))
    expect(datas(store)).toStrictEqual([{ ...COOLDOWN, owner: 'garage' }, { ...COOLDOWN, owner: 'phone' }, { ...COOLDOWN, owner: 'garage' }])
  })
})
