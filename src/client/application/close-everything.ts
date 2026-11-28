import { UiMode } from '../../protocol/page-vocabulary'
import { closeAll } from '../domain/owner-registry'
import { cleanupOwner } from './cleanup-owner'
import { DEMO_OWNERS } from './demos/demo-catalog'
import { sendStackCommand } from './stack-messages'
import { updateBookkeeping, type UseCaseContext } from './use-case-context'

function closeOpenSurfaces(context: UseCaseContext): void {
  const session = context.store.read()
  if (session.mode === UiMode.Idle) return
  const { registry, command } = closeAll(session.registry)
  context.store.write({ ...session, registry })
  updateBookkeeping(context, { administrationCloseSeq: command.seq })
  sendStackCommand(context, session.registry, command)
}

export function closeEverything(context: UseCaseContext): void {
  closeOpenSurfaces(context)
  DEMO_OWNERS.forEach((owner) => cleanupOwner(context, owner))
}
