import { ToPage } from '../../protocol/to-page'
import { ReportKind } from '../../shared/report/report-kind'
import type { ClientPorts } from './ports'
import type { SessionStore } from './session-state'
import { traceLine } from './trace'

export function followWalking(ports: ClientPorts, store: SessionStore, walking: boolean): void {
  const session = store.read()
  if (session.walking === walking) return
  store.write({ ...session, walking })
  ports.nui.send({ type: ToPage.Modality, modality: session.modality, walking })
  traceLine(ports, store, { at: ports.clock.now(), kind: ReportKind.ModalityChanged, data: { modality: session.modality, walking } })
}
