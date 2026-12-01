import type { CommandReply } from './ports'
import type { ServerContext } from './server-context'
import { prefixBlock } from './server-log'

export function deniedCommand(context: ServerContext, source: number, reply: CommandReply): void {
  const line = context.log.translate('log.command.denied')
  prefixBlock([line]).forEach(reply)
  if (context.allowsDeniedLine(source)) context.log.printPlayer(source, line)
}
