import { InputSource, IntentPhase, type Intent } from '../../protocol/intents'
import { sendIntents } from './send-intents'
import type { UseCaseContext } from './use-case-context'

const PHASES_OF_ONE_PRESS: readonly IntentPhase[] = Object.freeze([IntentPhase.Press, IntentPhase.Release])

export function sendConsoleIntents(context: UseCaseContext, intent: Intent, count: number): void {
  const { ports, store } = context
  const phases = Array.from({ length: count }, () => PHASES_OF_ONE_PRESS).flat()
  sendIntents(ports, store, phases.map((phase) => ({ intent, phase, source: InputSource.Console })))
}
