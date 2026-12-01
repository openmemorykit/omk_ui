import type { ServerChannel } from '../../../src/client/application/ports'
import type { ReportEnvelope } from '../../../src/shared/report/report-envelope'

export interface ServerChannelFake extends ServerChannel {
  readonly reports: readonly ReportEnvelope[]
  readonly readyAnnouncements: number
}

export function createServerChannelFake(): ServerChannelFake {
  const reports: ReportEnvelope[] = []
  let readyAnnouncements = 0
  return {
    report(envelope) {
      reports.push(envelope)
    },
    announceReady() {
      readyAnnouncements += 1
    },
    get readyAnnouncements() {
      return readyAnnouncements
    },
    reports,
  }
}
