import { describe, expect, it } from 'vitest'
import { MessageDecision, createOriginCounters } from '../../../../src/page/infrastructure/host/origin-counters'
import { UNREADABLE_ORIGIN } from '../../../../src/page/infrastructure/host/message-origin'
import { ORIGIN_COUNTER_PAIRS_MAX, OriginCountField } from '../../../../src/protocol/origin-counts'

const OWN_ORIGIN = 'https://cfx-nui-omk_ui'
const OTHER_ORIGIN = 'https://elsewhere.example'
const PARENT = { name: 'parent' }
const TOP = { name: 'top' }
const STRANGER = { name: 'stranger' }
const FIRST_PAIR = 0
const EXTRA_ORIGINS = 3
const TWICE = 2
const NO_OTHERS = { [OriginCountField.Accepted]: 0, [OriginCountField.Refused]: 0 }

const win = { parent: PARENT, top: TOP } as unknown as Window
const eventFrom = (origin: string, source: unknown): MessageEvent<unknown> => new MessageEvent('message', { origin, source: source as MessageEventSource | null })
const pair = (origin: string, source: string, accepted: number, refused: number): Record<string, unknown> => ({
  [OriginCountField.Origin]: origin,
  [OriginCountField.Source]: source,
  [OriginCountField.Accepted]: accepted,
  [OriginCountField.Refused]: refused,
})

describe('counters of the messages received by origin and source kind', () => {
  it('starts empty', () => {
    expect(createOriginCounters(win).read()).toStrictEqual({ [OriginCountField.Pairs]: [], [OriginCountField.Others]: NO_OTHERS })
  })

  it.each([
    ['self', win],
    ['parent', PARENT],
    ['top', TOP],
    ['none', null],
    ['other', STRANGER],
  ])('counts a message whose source is %s as its own pair', (kind, source) => {
    const counters = createOriginCounters(win)
    counters.count(eventFrom(OWN_ORIGIN, source), MessageDecision.Accepted)
    expect(counters.read()[OriginCountField.Pairs]).toStrictEqual([pair(OWN_ORIGIN, kind, 1, 0)])
  })

  it('keeps the same origin from two kinds of source as two pairs, and counts the decisions apart', () => {
    const counters = createOriginCounters(win)
    counters.count(eventFrom(OWN_ORIGIN, win), MessageDecision.Accepted)
    counters.count(eventFrom(OWN_ORIGIN, win), MessageDecision.Accepted)
    counters.count(eventFrom(OWN_ORIGIN, win), MessageDecision.Refused)
    counters.count(eventFrom(OWN_ORIGIN, null), MessageDecision.Refused)
    counters.count(eventFrom(OTHER_ORIGIN, win), MessageDecision.Accepted)
    expect(counters.read()[OriginCountField.Pairs]).toStrictEqual([pair(OWN_ORIGIN, 'self', TWICE, 1), pair(OWN_ORIGIN, 'none', 0, 1), pair(OTHER_ORIGIN, 'self', 1, 0)])
  })

  it('keeps at most the first pairs and folds the later ones into the others, which keep their decisions', () => {
    const counters = createOriginCounters(win)
    for (let position = 0; position < ORIGIN_COUNTER_PAIRS_MAX; position += 1) counters.count(eventFrom(`https://origin-${String(position)}.example`, win), MessageDecision.Accepted)
    for (let position = 0; position < EXTRA_ORIGINS; position += 1) counters.count(eventFrom(`https://late-${String(position)}.example`, win), MessageDecision.Accepted)
    counters.count(eventFrom('https://late-0.example', win), MessageDecision.Refused)
    const read = counters.read()
    expect(read[OriginCountField.Pairs]).toHaveLength(ORIGIN_COUNTER_PAIRS_MAX)
    expect(read[OriginCountField.Others]).toStrictEqual({ [OriginCountField.Accepted]: EXTRA_ORIGINS, [OriginCountField.Refused]: 1 })
  })

  it('goes on counting a pair it already holds once the bound is reached', () => {
    const counters = createOriginCounters(win)
    for (let position = 0; position < ORIGIN_COUNTER_PAIRS_MAX + EXTRA_ORIGINS; position += 1) counters.count(eventFrom(`https://origin-${String(position)}.example`, win), MessageDecision.Accepted)
    counters.count(eventFrom('https://origin-0.example', win), MessageDecision.Refused)
    const read = counters.read()
    expect((read[OriginCountField.Pairs] as readonly unknown[])[FIRST_PAIR]).toStrictEqual(pair('https://origin-0.example', 'self', 1, 1))
    expect(read[OriginCountField.Others]).toStrictEqual({ [OriginCountField.Accepted]: EXTRA_ORIGINS, [OriginCountField.Refused]: 0 })
  })

  it('writes an origin it cannot read as unreadable and a missing one as unknown', () => {
    const counters = createOriginCounters(win)
    const hostile = new MessageEvent('message', { source: win })
    Object.defineProperty(hostile, 'origin', { get: () => { throw new Error('denied') } })
    counters.count(hostile, MessageDecision.Refused)
    counters.count(eventFrom('', win), MessageDecision.Accepted)
    expect(counters.read()[OriginCountField.Pairs]).toStrictEqual([pair(UNREADABLE_ORIGIN, 'self', 0, 1), pair('unknown', 'self', 1, 0)])
  })

  it('hands out a copy, so that a later message does not change what was read', () => {
    const counters = createOriginCounters(win)
    counters.count(eventFrom(OWN_ORIGIN, win), MessageDecision.Accepted)
    const before = counters.read()
    counters.count(eventFrom(OWN_ORIGIN, win), MessageDecision.Accepted)
    expect(before[OriginCountField.Pairs]).toStrictEqual([pair(OWN_ORIGIN, 'self', 1, 0)])
  })
})
