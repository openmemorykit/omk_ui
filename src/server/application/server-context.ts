import { createOperationLimiter } from '@openmemorykit/core/shared'
import type { ServerPorts } from './ports'
import { ReadyClients } from './ready-clients'
import { ReportIntake } from './report-intake'
import { createServerLog, type ServerLog } from './server-log'
import { SnapshotRequests } from './snapshot-requests'
import { TraceSessions } from './trace-sessions'

export interface ServerContext {
  readonly ports: ServerPorts
  readonly kitVersion: string
  readonly log: ServerLog
  readonly traces: TraceSessions
  readonly intake: ReportIntake
  readonly readyClients: ReadyClients
  readonly snapshots: SnapshotRequests
  readonly allowsDeniedLine: (player: number) => boolean
  nextAskId(): number
}

export function createServerContext(ports: ServerPorts, kitVersion: string): ServerContext {
  let lastAskId = 0
  const allowsDeniedOperation = createOperationLimiter(ports.clock)
  return {
    ports,
    kitVersion,
    log: createServerLog(ports),
    traces: new TraceSessions(),
    intake: new ReportIntake(),
    readyClients: new ReadyClients(),
    snapshots: new SnapshotRequests(),
    allowsDeniedLine: (player) => allowsDeniedOperation(String(player)),
    nextAskId() {
      lastAskId += 1
      return lastAskId
    },
  }
}
