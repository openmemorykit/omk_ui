import type { ReportPayload } from '../../shared/report/report-envelope'
import { ReportKind } from '../../shared/report/report-kind'
import type { ClientPorts } from './ports'
import type { RefusalSeries, SessionStore } from './session-state'
import { ONE_LINE_PER_MINUTE_MS, traceLine } from './trace'

type OpenRefusal = ReportPayload<typeof ReportKind.OpenRefused>

const NO_OWNER = ''

function keyOf(refusal: OpenRefusal): string {
  return `${refusal.owner ?? NO_OWNER}:${refusal.reason}`
}

function continuesSeries(series: RefusalSeries | null, key: string, now: number): series is RefusalSeries {
  return series !== null && series.key === key && now - series.startedAt < ONE_LINE_PER_MINUTE_MS
}

function startSeries(store: SessionStore, series: RefusalSeries): void {
  const session = store.read()
  store.write({ ...session, trace: { ...session.trace, refusalSeries: series } })
}

function traceRepeats(ports: ClientPorts, store: SessionStore, ended: RefusalSeries | null): void {
  if (ended === null || ended.repeats === 0) return
  traceLine(ports, store, { at: ports.clock.now(), kind: ReportKind.OpenRefused, data: { ...ended.refusal, repeats: ended.repeats } })
}

export function endRefusalSeries(ports: ClientPorts, store: SessionStore): void {
  const { refusalSeries } = store.read().trace
  traceRepeats(ports, store, refusalSeries)
  if (refusalSeries === null) return
  const session = store.read()
  store.write({ ...session, trace: { ...session.trace, refusalSeries: null } })
}

export function traceOpenRefused(ports: ClientPorts, store: SessionStore, refusal: OpenRefusal): void {
  const now = ports.clock.now()
  const key = keyOf(refusal)
  const { refusalSeries } = store.read().trace
  if (continuesSeries(refusalSeries, key, now)) {
    startSeries(store, { ...refusalSeries, repeats: refusalSeries.repeats + 1 })
    return
  }
  traceRepeats(ports, store, refusalSeries)
  startSeries(store, { key, refusal, startedAt: now, repeats: 0 })
  traceLine(ports, store, { at: now, kind: ReportKind.OpenRefused, data: refusal })
}
