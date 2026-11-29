import { appendTrace, type TraceBuffer, type TraceLine } from '../domain/trace-buffer'
import { ReportKind } from '../../shared/report/report-kind'
import type { ClientPorts } from './ports'
import type { SessionStore } from './session-state'

export const ONE_LINE_PER_MINUTE_MS = 60_000
export const LIMITED_TRACE_KEYS_MAX = 256

function sendNewestLine(ports: ClientPorts, buffer: TraceBuffer): void {
  buffer.lines.slice(-1).forEach((newest) => ports.server.report(newest))
}

function recordLine(ports: ClientPorts, store: SessionStore, line: TraceLine): void {
  const session = store.read()
  const buffer = appendTrace(session.trace.buffer, line)
  if (buffer === session.trace.buffer) return
  store.write({ ...session, trace: { ...session.trace, buffer } })
  if (session.trace.active) sendNewestLine(ports, buffer)
}

export function traceLine(ports: ClientPorts, store: SessionStore, line: TraceLine): void {
  try {
    recordLine(ports, store, line)
  } catch {
    return
  }
}

export function rememberedAt(lastLimitedAt: ReadonlyMap<string, number>, key: string, now: number): ReadonlyMap<string, number> {
  const remembered = new Map(lastLimitedAt)
  remembered.delete(key)
  remembered.set(key, now)
  const oldest = remembered.keys().next()
  if (remembered.size > LIMITED_TRACE_KEYS_MAX && oldest.done !== true) remembered.delete(oldest.value)
  return remembered
}

export function limitedWindowStillOpen(lastLimitedAt: ReadonlyMap<string, number>, key: string, now: number, intervalMs: number): boolean {
  const lastWrittenAt = lastLimitedAt.get(key)
  return lastWrittenAt !== undefined && now - lastWrittenAt < intervalMs
}

export function traceLimited(ports: ClientPorts, store: SessionStore, line: TraceLine, key: string, intervalMs: number): void {
  const now = ports.clock.now()
  const session = store.read()
  if (limitedWindowStillOpen(session.trace.lastLimitedAt, key, now, intervalMs)) return
  store.write({ ...session, trace: { ...session.trace, lastLimitedAt: rememberedAt(session.trace.lastLimitedAt, key, now) } })
  traceLine(ports, store, line)
}

export function traceForgedCall(ports: ClientPorts, store: SessionStore, call: string, key: string = call): void {
  traceLimited(ports, store, { at: ports.clock.now(), kind: ReportKind.ForgedCall, data: { call } }, `${ReportKind.ForgedCall}:${key}`, ONE_LINE_PER_MINUTE_MS)
}
