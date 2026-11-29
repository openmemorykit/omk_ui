import { REPORT_TEXT_MAX_LENGTH } from '../../shared/report/report-payloads'
import { traceForgedCall } from './trace'
import type { UseCaseContext } from './use-case-context'

export function traceForgedLocalEvent(context: UseCaseContext, event: string, caller: string): void {
  traceForgedCall(context.ports, context.store, `${event} from ${caller}`.slice(0, REPORT_TEXT_MAX_LENGTH), event)
}
