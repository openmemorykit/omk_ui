import { runSubcommand, unknownSubcommandLines } from './commands/run-subcommand'
import { clientReady } from './client-ready'
import { deniedCommand } from './denied-command'
import { createLocaleWarningQueue } from './locale-warnings'
import { playerDropped } from './player-dropped'
import type { ServerKit, ServerPorts } from './ports'
import { flushExpiredSnapshots, receiveReport } from './receive-report'
import { createServerContext } from './server-context'
import { notifyFromResource } from './server-notify'
import { serverStarted } from './server-started'

export function createServerKit(ports: ServerPorts, version: string): ServerKit {
  const context = createServerContext(ports, version)
  const localeWarnings = createLocaleWarningQueue(context)

  function printingLocaleWarningsAfter<Arguments extends readonly unknown[], Result>(entry: (...args: Arguments) => Result): (...args: Arguments) => Result {
    return (...args) => {
      const result = entry(...args)
      localeWarnings.printAll()
      return result
    }
  }

  return {
    command: printingLocaleWarningsAfter((subcommand, args, reply) => runSubcommand(context, subcommand, args, reply)),
    unknownSubcommand: printingLocaleWarningsAfter((name, reply) => unknownSubcommandLines(context, name).forEach(reply)),
    denied: printingLocaleWarningsAfter((source, reply) => deniedCommand(context, source, reply)),
    report: printingLocaleWarningsAfter((source, raw) => receiveReport(context, source, raw)),
    playerDropped: printingLocaleWarningsAfter((source) => playerDropped(context, source)),
    clientReady: printingLocaleWarningsAfter((source) => clientReady(context, source)),
    notifyExport: printingLocaleWarningsAfter((target, notification, caller) => notifyFromResource(context, target, notification, caller)),
    started: printingLocaleWarningsAfter(() => serverStarted(context)),
    flushExpired: printingLocaleWarningsAfter(() => flushExpiredSnapshots(context)),
    localeWarning: (warning) => localeWarnings.add(warning),
  }
}
