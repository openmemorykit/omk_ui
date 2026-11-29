import { ReportKind } from '../../shared/report/report-kind'
import { ONE_LINE_PER_MINUTE_MS, traceLimited } from './trace'
import type { UseCaseContext } from './use-case-context'

export function traceForgedLocalEvent(context: UseCaseContext, event: string, caller: string): void {
  const { ports, store } = context
  traceLimited(ports, store, { at: ports.clock.now(), kind: ReportKind.ForgedCall, data: { call: `${event} by ${caller}` } }, `${ReportKind.ForgedCall}:${event}`, ONE_LINE_PER_MINUTE_MS)
}
