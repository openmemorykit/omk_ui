import type { FromPageMessage } from '../../protocol/from-page'
import { pageErrorMessage } from './page-errors'

export const LOGO_MAX_SIDE = 256
export const LOGO_REFUSAL_PREFIX = 'logo refused:'

const NO_STACK = ''

export function logoRefusal(width: number, height: number): FromPageMessage | null {
  if (width <= LOGO_MAX_SIDE && height <= LOGO_MAX_SIDE) return null
  return pageErrorMessage(`${LOGO_REFUSAL_PREFIX} ${String(width)}x${String(height)} is above ${String(LOGO_MAX_SIDE)}x${String(LOGO_MAX_SIDE)}`, NO_STACK)
}
