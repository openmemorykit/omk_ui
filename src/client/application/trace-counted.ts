import type { TraceLine } from '../domain/trace-buffer'
import { CONSOLE_PREFIX } from './limited-console'
import type { ClientPorts } from './ports'
import type { SessionStore } from './session-state'
import { limitedWindowStillOpen, remembered, rememberedAt, traceLine } from './trace'

const REPEAT_SIGN = '×'

function withoutRepeats(repeats: ReadonlyMap<string, number>, key: string): ReadonlyMap<string, number> {
  const rest = new Map(repeats)
  rest.delete(key)
  return rest
}

function printRepeats(ports: ClientPorts, line: TraceLine, repeats: number): void {
  ports.console.print(`${CONSOLE_PREFIX} ${line.kind} ${JSON.stringify(line.data)} ${REPEAT_SIGN}${repeats}`)
}

export function traceCounted(ports: ClientPorts, store: SessionStore, line: TraceLine, key: string, intervalMs: number): void {
  const now = ports.clock.now()
  const session = store.read()
  const { trace } = session
  const counted = trace.repeats.get(key) ?? 0
  if (limitedWindowStillOpen(trace.lastLimitedAt, key, now, intervalMs)) {
    store.write({ ...session, trace: { ...trace, repeats: remembered(trace.repeats, key, counted + 1) } })
    return
  }
  store.write({ ...session, trace: { ...trace, lastLimitedAt: rememberedAt(trace.lastLimitedAt, key, now), repeats: withoutRepeats(trace.repeats, key) } })
  if (counted > 0) printRepeats(ports, line, counted)
  traceLine(ports, store, line)
}
