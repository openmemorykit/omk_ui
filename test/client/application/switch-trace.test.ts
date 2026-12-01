import { afterEach, describe, expect, it } from 'vitest'
import { OpenBlocker } from '@openmemorykit/ui/contract'
import { traceOpenRefused } from '../../../src/client/application/open-refusal'
import { switchTrace, traceFlushFailedLine } from '../../../src/client/application/switch-trace'
import { PLAYER_REPORT_BUCKET } from '../../../src/shared/report/report-bucket'
import { traceLine } from '../../../src/client/application/trace'
import { TRACE_CAPACITY } from '../../../src/client/domain/trace-buffer'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { expectKeepInputNeverTurnedOn, storeWith, watchedPorts } from './watched-ports'

const FIRST_LINE = { at: 10, kind: ReportKind.ModeChanged, data: { from: UiMode.Idle, to: UiMode.Radial } }
const SECOND_LINE = { at: 20, kind: ReportKind.ModeChanged, data: { from: UiMode.Radial, to: UiMode.Idle } }
const ALTERNATING = 2
const THREE_REFUSALS = 3
const LIVE_LINE = { at: 30, kind: ReportKind.PagePaused, data: { paused: true } }

afterEach(expectKeepInputNeverTurnedOn)

function pausedLine(index: number): typeof LIVE_LINE {
  return { at: index, kind: ReportKind.PagePaused, data: { paused: index % ALTERNATING === 0 } }
}

describe('switchTrace', () => {
  it('sends the held-back count of the last refused series when the journal is turned on', () => {
    const ports = watchedPorts()
    const store = storeWith()
    for (let refused = 0; refused < THREE_REFUSALS; refused += 1) traceOpenRefused(ports, store, { reason: OpenBlocker.Cooldown })
    switchTrace(ports, store, true)
    expect(ports.server.reports.map((report) => report.data)).toStrictEqual([{ reason: OpenBlocker.Cooldown }, { reason: OpenBlocker.Cooldown, repeats: THREE_REFUSALS - 1 }])
  })

  it('sends nothing while the trace is off', () => {
    const ports = watchedPorts()
    const store = storeWith()
    traceLine(ports, store, FIRST_LINE)
    switchTrace(ports, store, false)
    expect(ports.server.reports).toStrictEqual([])
    expect(store.read().trace.active).toBe(false)
  })

  it('drains the ring to the server in order when the trace turns on', () => {
    const ports = watchedPorts()
    const store = storeWith()
    traceLine(ports, store, FIRST_LINE)
    traceLine(ports, store, SECOND_LINE)
    switchTrace(ports, store, true)
    expect(ports.server.reports).toStrictEqual([FIRST_LINE, SECOND_LINE])
    expect(store.read().trace.buffer.lines).toStrictEqual([])
    expect(store.read().trace.active).toBe(true)
  })

  it('sends new lines live once on, and drains nothing twice on a repeated activation', () => {
    const ports = watchedPorts()
    const store = storeWith()
    traceLine(ports, store, FIRST_LINE)
    switchTrace(ports, store, true)
    traceLine(ports, store, LIVE_LINE)
    switchTrace(ports, store, true)
    expect(ports.server.reports).toStrictEqual([FIRST_LINE, LIVE_LINE])
  })

  it('empties the ring when the trace turns off, so a reactivation resends nothing already sent', () => {
    const ports = watchedPorts()
    const store = storeWith()
    switchTrace(ports, store, true)
    traceLine(ports, store, LIVE_LINE)
    switchTrace(ports, store, false)
    traceLine(ports, store, SECOND_LINE)
    switchTrace(ports, store, true)
    expect(ports.server.reports).toStrictEqual([LIVE_LINE, SECOND_LINE])
  })

  it('never lets a failing server channel escape', () => {
    const ports = watchedPorts()
    const store = storeWith()
    traceLine(ports, store, FIRST_LINE)
    const brokenServer = { ...ports, server: { announceReady: () => undefined, report: (): never => { throw new Error('offline') } } }
    expect(() => switchTrace(brokenServer, store, true)).not.toThrow()
    expect(store.read().trace.active).toBe(true)
  })

  it('never lets a failing session store escape', () => {
    const ports = watchedPorts()
    const brokenStore = { read: (): never => { throw new Error('store gone') }, write: (): void => undefined }
    expect(() => switchTrace(ports, brokenStore, true)).not.toThrow()
  })

  it('keeps sending the next lines when one fails, and prints one console line with the number of lines it could not send', () => {
    const ports = watchedPorts()
    const store = storeWith()
    const lines = [FIRST_LINE, SECOND_LINE, LIVE_LINE]
    lines.forEach((line) => traceLine(ports, store, line))
    const sent: number[] = []
    const flaky = { ...ports, server: { announceReady: (): void => undefined, report: (line: { readonly at: number }): void => { if (line.at === SECOND_LINE.at) throw new Error('offline'); sent.push(line.at) } } }
    switchTrace(flaky, store, true)
    expect(sent).toStrictEqual([FIRST_LINE.at, LIVE_LINE.at])
    expect(ports.console.printed).toStrictEqual([traceFlushFailedLine(1)])
  })

  it('prints nothing when every line is sent', () => {
    const ports = watchedPorts()
    const store = storeWith()
    traceLine(ports, store, FIRST_LINE)
    switchTrace(ports, store, true)
    expect(ports.console.printed).toStrictEqual([])
  })

  it('sends only the newest lines the server bucket can take at once, in order', () => {
    const ports = watchedPorts()
    const store = storeWith()
    const lines = Array.from({ length: TRACE_CAPACITY }, (_unused, index) => pausedLine(index))
    lines.forEach((line) => traceLine(ports, store, line))
    switchTrace(ports, store, true)
    expect(ports.server.reports).toStrictEqual(lines.slice(-PLAYER_REPORT_BUCKET.capacity))
    expect(store.read().trace.buffer.lines).toStrictEqual([])
  })
})
