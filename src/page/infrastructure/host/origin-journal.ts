import { pageErrorMessage } from '../../application/page-errors'
import type { FromPageMessage } from '../../../protocol/from-page'
import type { ToPageMessage } from '../../../protocol/to-page'
import { originOf, sourceOf } from './message-origin'

export const ORIGIN_JOURNAL_MAX = 8
export const ORIGIN_PENDING_MAX = 4
export const ORIGIN_LINE_PREFIX = 'message origin:'

const NO_STACK = ''
const NONE = 0
const REFUSED_TYPE = 'refused'

export type OriginReport = (message: FromPageMessage) => boolean
export type ReadType = ToPageMessage['type'] | null

function lostSuffix(lost: number): string {
  return lost > NONE ? `, ${String(lost)} reports lost` : ''
}

// Temporary (removed by task 14): tells which message opened each origin line and how late it came, for the survey of the origin line.
function surveySuffix(readType: ReadType, rank: number): string {
  return `, first ${readType ?? REFUSED_TYPE}, rank ${String(rank)}`
}

export function createOriginJournal(win: Window, report: OriginReport): (event: MessageEvent<unknown>, readType: ReadType) => void {
  const seen = new Set<string>()
  let lost = NONE
  let rank = NONE
  return (event, readType) => {
    rank += 1
    if (seen.size >= ORIGIN_JOURNAL_MAX) return
    const line = `${ORIGIN_LINE_PREFIX} ${originOf(event)}, source ${sourceOf(win, event)}`
    if (seen.has(line)) return
    if (report(pageErrorMessage(`${line}${lostSuffix(lost)}${surveySuffix(readType, rank)}`, NO_STACK))) {
      seen.add(line)
      lost = NONE
      return
    }
    lost += 1
  }
}
