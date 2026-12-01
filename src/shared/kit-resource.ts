import { KIT_RESOURCE } from '@openmemorykit/ui/contract'

export function startRefusalLine(foundName: string): string {
  return `${KIT_RESOURCE} refuses to start: its folder must be named ${KIT_RESOURCE}, found ${foundName}`
}
