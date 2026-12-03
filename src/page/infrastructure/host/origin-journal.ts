import { FromPage, type FromPageMessage } from '../../../protocol/from-page'
import { PageTraceKind } from '../../../shared/report/page-trace-kind'
import { originOf, sourceOf } from './message-origin'

export const ORIGIN_JOURNAL_MAX = 8
export const ORIGIN_PENDING_MAX = 4

const NONE = 0

export type OriginReport = (message: FromPageMessage) => boolean

export function createOriginJournal(win: Window, report: OriginReport): (event: MessageEvent<unknown>) => void {
  const seen = new Set<string>()
  let lost = NONE
  return (event) => {
    if (seen.size >= ORIGIN_JOURNAL_MAX) return
    const origin = originOf(event)
    const source = sourceOf(win, event)
    const pair = `${source} ${origin}`
    if (seen.has(pair)) return
    if (report({ type: FromPage.Trace, kind: PageTraceKind.MessageOrigin, data: { origin, source, lost } })) {
      seen.add(pair)
      lost = NONE
      return
    }
    lost += 1
  }
}
