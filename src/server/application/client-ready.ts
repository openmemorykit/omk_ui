import { CommandKind } from '../../shared/net/net-events'
import { printIgnoredReports } from './receive-report'
import type { ServerContext } from './server-context'

export function clientReady(context: ServerContext, source: number): void {
  const { ports, intake, readyClients, traces, log } = context
  if (!ports.players.exists(source)) return
  const now = ports.clock.now()
  const admitted = intake.admit(source, now)
  printIgnoredReports(context, now)
  if (!admitted) return
  const isFirstAnnouncement = readyClients.markAnnounced(source)
  if (!isFirstAnnouncement || !traces.isActive(source)) return
  ports.clients.send(source, { kind: CommandKind.Trace, active: true })
  log.printPlayer(source, log.translate('log.trace.clientReady'))
}
