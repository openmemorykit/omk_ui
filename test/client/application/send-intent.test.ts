import { afterEach, describe, expect, it } from 'vitest'
import { sendIntent, sendIntents } from '../../../src/client/application/send-intents'
import { INITIAL_CLIENT_SESSION } from '../../../src/client/application/session-state'
import { InputSource, Intent, IntentPhase } from '../../../src/protocol/intents'
import { ToPage } from '../../../src/protocol/to-page'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { expectKeepInputNeverTurnedOn, linesOf, storeWith, watchedPorts } from './watched-ports'

const NOW = 4000
const SECOND_SEQUENCE = 2
const THIRD_SEQUENCE = 3
const PRESS = { intent: Intent.Down, phase: IntentPhase.Press, source: InputSource.Pad } as const

afterEach(expectKeepInputNeverTurnedOn)

describe('sendIntent', () => {
  it('sends the intent to the page with the next sequence number and remembers it', () => {
    const ports = watchedPorts(NOW)
    const link = sendIntent(ports, INITIAL_CLIENT_SESSION.link, PRESS)
    expect(ports.nui.sentOfType(ToPage.Intent)).toStrictEqual([{ type: ToPage.Intent, ...PRESS, seq: 1 }])
    expect(link.intentSeq).toBe(1)
    expect(link.unackedSince).toBe(NOW)
    expect(link.lastIntent).toStrictEqual({ intent: PRESS.intent, source: PRESS.source, seq: 1, at: NOW })
  })

  it('keeps the date of the oldest intent the page has not acknowledged', () => {
    const ports = watchedPorts(NOW)
    const first = sendIntent(ports, INITIAL_CLIENT_SESSION.link, PRESS)
    ports.clock.advance(NOW)
    const second = sendIntent(ports, first, PRESS)
    expect(second.intentSeq).toBe(SECOND_SEQUENCE)
    expect(second.unackedSince).toBe(NOW)
  })
})

describe('sendIntents', () => {
  const RELEASE = { ...PRESS, phase: IntentPhase.Release } as const
  const SECOND_PRESS = { ...PRESS, intent: Intent.Confirm } as const

  it('sends each intent to the page and writes the press of each to the trace with its sequence number', () => {
    const ports = watchedPorts(NOW)
    const store = storeWith()
    sendIntents(ports, store, [PRESS, RELEASE, SECOND_PRESS])
    expect(ports.nui.sentOfType(ToPage.Intent).map((message) => message.seq)).toStrictEqual([1, SECOND_SEQUENCE, THIRD_SEQUENCE])
    expect(linesOf(store, ReportKind.Intent).map((line) => line.data)).toStrictEqual([
      { intent: Intent.Down, source: InputSource.Pad, seq: 1 },
      { intent: Intent.Confirm, source: InputSource.Pad, seq: THIRD_SEQUENCE },
    ])
    expect(store.read().link.intentSeq).toBe(THIRD_SEQUENCE)
  })

  it('traces the same intent pressed again, since each press has its own sequence number', () => {
    const ports = watchedPorts(NOW)
    const store = storeWith()
    sendIntents(ports, store, [PRESS])
    sendIntents(ports, store, [PRESS])
    expect(linesOf(store, ReportKind.Intent)).toHaveLength(SECOND_SEQUENCE)
  })
})
