import { traceForgedCall } from './trace'
import type { UseCaseContext } from './use-case-context'

export function traceForgedLocalEvent(context: UseCaseContext, event: string, caller: string): void {
  traceForgedCall(context.ports, context.store, `${event} by ${caller}`, event)
}
