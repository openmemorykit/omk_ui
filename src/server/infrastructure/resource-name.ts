import { guardedCall } from '../../shared/guarded-call'
import { KIT_RESOURCE } from '@openmemorykit/ui/contract'

const IGNORE_REFUSAL_FAILURE = (): void => undefined

export function isRunningAsKit(onRefused: (found: string) => void): boolean {
  const found = GetCurrentResourceName()
  if (found === KIT_RESOURCE) return true
  guardedCall(IGNORE_REFUSAL_FAILURE, 'refused resource name', () => onRefused(found), undefined)
  return false
}
