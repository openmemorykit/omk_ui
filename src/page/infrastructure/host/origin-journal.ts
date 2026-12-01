import { pageErrorMessage } from '../../application/page-errors'
import type { FromPageMessage } from '../../../protocol/from-page'
import { originOf, sourceOf } from './message-origin'

export const ORIGIN_JOURNAL_MAX = 8
export const ORIGIN_PENDING_MAX = 4
export const ORIGIN_LINE_PREFIX = 'message origin:'

const NO_STACK = ''
const NONE = 0

export type OriginReport = (message: FromPageMessage) => boolean

function lostSuffix(lost: number): string {
  return lost > NONE ? `, ${String(lost)} reports lost` : ''
}

export function createOriginJournal(win: Window, report: OriginReport): (event: MessageEvent<unknown>) => void {
  const seen = new Set<string>()
  let lost = NONE
  return (event) => {
    if (seen.size >= ORIGIN_JOURNAL_MAX) return
    const line = `${ORIGIN_LINE_PREFIX} ${originOf(event)}, source ${sourceOf(win, event)}`
    if (seen.has(line)) return
    if (report(pageErrorMessage(`${line}${lostSuffix(lost)}`, NO_STACK))) {
      seen.add(line)
      lost = NONE
      return
    }
    lost += 1
  }
}
