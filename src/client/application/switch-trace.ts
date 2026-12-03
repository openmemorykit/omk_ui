import type { ReportEnvelope } from '../../shared/report/report-envelope'
import { PLAYER_REPORT_BUCKET } from '../../shared/report/report-bucket'
import { drainTrace, EMPTY_TRACE } from '../domain/trace-buffer'
import { CONSOLE_PREFIX, printLimited } from './limited-console'
import { endRefusalSeries } from './open-refusal'
import type { ClientPorts } from './ports'
import type { SessionStore } from './session-state'
import { ONE_LINE_PER_MINUTE_MS } from './trace'

const TRACE_FLUSH_KEY = 'traceFlush'

export function traceFlushFailedLine(lost: number): string {
  return `${CONSOLE_PREFIX} trace turned on, ${String(lost)} buffered line(s) could not be sent to the server`
}

function sendCountingFailures(ports: ClientPorts, lines: readonly ReportEnvelope[]): number {
  let failures = 0
  for (const line of lines) {
    try {
      ports.server.report(line)
    } catch {
      failures += 1
    }
  }
  return failures
}

function applyTraceSwitch(ports: ClientPorts, store: SessionStore, active: boolean): void {
  if (store.read().trace.active === active) return
  endRefusalSeries(ports, store)
  const session = store.read()
  if (!active) {
    store.write({ ...session, trace: { ...session.trace, active: false, buffer: EMPTY_TRACE } })
    return
  }
  const drained = drainTrace(session.trace.buffer)
  store.write({ ...session, trace: { ...session.trace, active: true, buffer: drained.buffer } })
  const lost = sendCountingFailures(ports, drained.lines.slice(-PLAYER_REPORT_BUCKET.capacity))
  if (lost > 0) printLimited(ports, store, TRACE_FLUSH_KEY, ONE_LINE_PER_MINUTE_MS, traceFlushFailedLine(lost))
}

export function switchTrace(ports: ClientPorts, store: SessionStore, active: boolean): void {
  try {
    applyTraceSwitch(ports, store, active)
  } catch {
    return
  }
}
