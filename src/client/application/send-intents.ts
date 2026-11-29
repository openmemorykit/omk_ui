import { IntentPhase, type IntentEvent } from '../../protocol/intents'
import { ToPage } from '../../protocol/to-page'
import { ReportKind } from '../../shared/report/report-kind'
import type { ClientPorts } from './ports'
import type { PageLink, SessionStore } from './session-state'
import { traceLine } from './trace'

export function sendIntent(ports: ClientPorts, link: PageLink, intent: IntentEvent): PageLink {
  const seq = link.intentSeq + 1
  ports.nui.send({ type: ToPage.Intent, ...intent, seq })
  const now = ports.clock.now()
  return { ...link, intentSeq: seq, unackedSince: link.unackedSince ?? now, lastIntent: { intent: intent.intent, source: intent.source, seq, at: now } }
}

export function sendIntents(ports: ClientPorts, store: SessionStore, intents: readonly IntentEvent[]): void {
  const session = store.read()
  const firstSeq = session.link.intentSeq + 1
  const link = intents.reduce((current, intent) => sendIntent(ports, current, intent), session.link)
  store.write({ ...session, link })
  intents.forEach(({ intent, phase, source }, index) => {
    if (phase === IntentPhase.Press) traceLine(ports, store, { at: ports.clock.now(), kind: ReportKind.Intent, data: { intent, source, seq: firstSeq + index } })
  })
}
