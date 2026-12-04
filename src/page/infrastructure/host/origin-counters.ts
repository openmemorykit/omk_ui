import type { ValueOf } from '@openmemorykit/core/shared'
import type { MessageSource } from '../../../protocol/message-origin-vocabulary'
import { ORIGIN_COUNTER_PAIRS_MAX, OriginCountField } from '../../../protocol/origin-counts'
import type { JsonObject } from '../../../shared/report/json-value'
import { originOf, sourceOf } from './message-origin'

export const MessageDecision = { Accepted: 'accepted', Refused: 'refused' } as const
export type MessageDecision = ValueOf<typeof MessageDecision>

interface Tally { readonly accepted: number; readonly refused: number }
interface Pair extends Tally { readonly origin: string; readonly source: MessageSource }

export interface OriginCounters {
  readonly count: (event: MessageEvent<unknown>, decision: MessageDecision) => void
  readonly read: () => JsonObject
}

const EMPTY_TALLY: Tally = { accepted: 0, refused: 0 }

function tallied<Counted extends Tally>(counted: Counted, decision: MessageDecision): Counted {
  return decision === MessageDecision.Accepted ? { ...counted, accepted: counted.accepted + 1 } : { ...counted, refused: counted.refused + 1 }
}
const tallyJson = (tally: Tally): JsonObject => ({ [OriginCountField.Accepted]: tally.accepted, [OriginCountField.Refused]: tally.refused })
const pairJson = (pair: Pair): JsonObject => ({ [OriginCountField.Origin]: pair.origin, [OriginCountField.Source]: pair.source, ...tallyJson(pair) })

export function createOriginCounters(win: Window): OriginCounters {
  let pairs: readonly Pair[] = []
  let others = EMPTY_TALLY
  return {
    count(event, decision) {
      const origin = originOf(event)
      const source = sourceOf(win, event)
      const known = pairs.find((pair) => pair.origin === origin && pair.source === source)
      if (known !== undefined) pairs = pairs.map((pair) => (pair === known ? tallied(pair, decision) : pair))
      else if (pairs.length < ORIGIN_COUNTER_PAIRS_MAX) pairs = [...pairs, { origin, source, ...tallied(EMPTY_TALLY, decision) }]
      else others = tallied(others, decision)
    },
    read: () => ({ [OriginCountField.Pairs]: pairs.map(pairJson), [OriginCountField.Others]: tallyJson(others) }),
  }
}
