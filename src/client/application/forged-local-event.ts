import { cutText } from '../../shared/cut-text'
import { REPORT_TEXT_MAX_LENGTH } from '../../shared/report/report-payloads'
import { traceForgedCall } from './trace'
import type { UseCaseContext } from './use-case-context'

export function traceForgedLocalEvent(context: UseCaseContext, event: string, caller: string): void {
  traceForgedCall(context.ports, context.store, cutText(`${event} from ${caller}`, REPORT_TEXT_MAX_LENGTH), event)
}
