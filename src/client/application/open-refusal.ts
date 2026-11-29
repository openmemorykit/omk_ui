import type { ReportPayload } from '../../shared/report/report-envelope'
import { ReportKind } from '../../shared/report/report-kind'
import type { ClientPorts } from './ports'
import type { SessionStore } from './session-state'
import { ONE_LINE_PER_MINUTE_MS } from './trace'
import { traceCounted } from './trace-counted'

const NO_OWNER = ''

export function traceOpenRefused(ports: ClientPorts, store: SessionStore, refusal: ReportPayload<typeof ReportKind.OpenRefused>): void {
  const key = `${ReportKind.OpenRefused}:${refusal.owner ?? NO_OWNER}:${refusal.reason}`
  traceCounted(ports, store, { at: ports.clock.now(), kind: ReportKind.OpenRefused, data: refusal }, key, ONE_LINE_PER_MINUTE_MS)
}
