import { OpenBlocker } from '@openmemorykit/ui/contract'
import { afterEach, describe, expect, it } from 'vitest'
import { CONSOLE_PREFIX } from '../../../src/client/application/limited-console'
import { LIMITED_TRACE_KEYS_MAX, ONE_LINE_PER_MINUTE_MS } from '../../../src/client/application/trace'
import { traceCounted } from '../../../src/client/application/trace-counted'
import type { TraceLine } from '../../../src/client/domain/trace-buffer'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { expectKeepInputNeverTurnedOn, linesOf, storeWith, watchedPorts } from './watched-ports'

const KEY = 'refusal'
const OTHER_KEY = 'other refusal'
const FIVE = 5
const FOUR_MORE = 4
const ONCE_REPEATED = 1
const TWO_KEYS = 2

const refused = (at: number, reason: OpenBlocker = OpenBlocker.Cooldown): TraceLine => ({ at, kind: ReportKind.OpenRefused, data: { reason } })

afterEach(expectKeepInputNeverTurnedOn)

describe('traceCounted', () => {
  it('traces the first line and counts the identical ones that follow, without printing them', () => {
    const ports = watchedPorts()
    const store = storeWith()
    Array.from({ length: FIVE }).forEach(() => traceCounted(ports, store, refused(ports.clock.now()), KEY, ONE_LINE_PER_MINUTE_MS))
    expect(linesOf(store, ReportKind.OpenRefused)).toHaveLength(1)
    expect(store.read().trace.repeats.get(KEY)).toBe(FOUR_MORE)
    expect(ports.console.printed).toStrictEqual([])
  })

  it('prints the count with the next line once the window has passed, then starts again from zero', () => {
    const ports = watchedPorts()
    const store = storeWith()
    Array.from({ length: FIVE }).forEach(() => traceCounted(ports, store, refused(ports.clock.now()), KEY, ONE_LINE_PER_MINUTE_MS))
    ports.clock.advance(ONE_LINE_PER_MINUTE_MS)
    traceCounted(ports, store, refused(ports.clock.now()), KEY, ONE_LINE_PER_MINUTE_MS)
    expect(ports.console.printed).toStrictEqual([`${CONSOLE_PREFIX} ${ReportKind.OpenRefused} {"reason":"${OpenBlocker.Cooldown}"} ×${FOUR_MORE}`])
    expect(store.read().trace.repeats.has(KEY)).toBe(false)
  })

  it('prints nothing for a line that was not repeated', () => {
    const ports = watchedPorts()
    const store = storeWith()
    traceCounted(ports, store, refused(ports.clock.now()), KEY, ONE_LINE_PER_MINUTE_MS)
    ports.clock.advance(ONE_LINE_PER_MINUTE_MS)
    traceCounted(ports, store, refused(ports.clock.now()), KEY, ONE_LINE_PER_MINUTE_MS)
    expect(ports.console.printed).toStrictEqual([])
  })

  it('counts each key on its own', () => {
    const ports = watchedPorts()
    const store = storeWith()
    traceCounted(ports, store, refused(0), KEY, ONE_LINE_PER_MINUTE_MS)
    traceCounted(ports, store, refused(0, OpenBlocker.PauseMenu), OTHER_KEY, ONE_LINE_PER_MINUTE_MS)
    traceCounted(ports, store, refused(0), KEY, ONE_LINE_PER_MINUTE_MS)
    expect(linesOf(store, ReportKind.OpenRefused)).toHaveLength(TWO_KEYS)
    expect([store.read().trace.repeats.get(KEY), store.read().trace.repeats.get(OTHER_KEY)]).toStrictEqual([ONCE_REPEATED, undefined])
  })

  it('forgets the oldest counted key beyond the bound', () => {
    const ports = watchedPorts()
    const store = storeWith()
    Array.from({ length: LIMITED_TRACE_KEYS_MAX + 1 }, (_unused, index) => {
      traceCounted(ports, store, refused(0), `key-${index}`, ONE_LINE_PER_MINUTE_MS)
      traceCounted(ports, store, refused(0), `key-${index}`, ONE_LINE_PER_MINUTE_MS)
    })
    expect(store.read().trace.repeats.size).toBe(LIMITED_TRACE_KEYS_MAX)
    expect(store.read().trace.repeats.has('key-0')).toBe(false)
  })
})
