import { KIT_RESOURCE } from '@openmemorykit/ui/contract'

export const KIT_RESOURCE_NAME = KIT_RESOURCE

export function startRefusalLine(foundName: string): string {
  return `${KIT_RESOURCE_NAME} refuses to start: its folder must be named ${KIT_RESOURCE_NAME}, found ${foundName}`
}
