import { describe, expect, it } from 'vitest'
import { SESSION_TOKEN_FIELD } from '../../../src/client/application/page-token'
import { receivePageTrace } from '../../../src/client/application/receive-page-trace'
import { ONE_LINE_PER_MINUTE_MS } from '../../../src/client/application/trace'
import { FromPage } from '../../../src/protocol/from-page'
import { MESSAGE_ORIGIN_MAX_LENGTH, MessageSource } from '../../../src/protocol/message-origin-vocabulary'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { createReadyHarness, tracedOfKind, withToken } from './use-case-harness'

const PAINTED = { panelId: 'whitelist/list', durationMs: 4 }
const TIMEOUT = { owner: 'whitelist', panelId: 'whitelist/add', submissionId: 1 }
const CONSOLE_LINE = '[omk_ui] unreadable page trace ignored'
const ORIGIN = { origin: 'nui://game', source: MessageSource.Parent, lost: 0 }
const WRONG_TOKEN = 'not-the-token'

describe('receivePageTrace', () => {
  it('records a panel painted line with the time of the client, and sends it live when the journal is on', () => {
    const harness = createReadyHarness()
    receivePageTrace(harness.context, withToken(harness, { kind: ReportKind.PanelPainted, data: PAINTED }))
    expect(tracedOfKind(harness, ReportKind.PanelPainted)).toStrictEqual([{ kind: ReportKind.PanelPainted, at: harness.ports.clock.now(), data: PAINTED }])
    expect(harness.ports.server.reports).toStrictEqual([])
    harness.store.write({ ...harness.store.read(), trace: { ...harness.store.read().trace, active: true } })
    receivePageTrace(harness.context, withToken(harness, { kind: ReportKind.FormTimeout, data: TIMEOUT }))
    expect(harness.ports.server.reports).toStrictEqual([{ kind: ReportKind.FormTimeout, at: harness.ports.clock.now(), data: TIMEOUT }])
  })

  it('refuses a kind the page may not trace, even a valid one, and says so once a minute', () => {
    const harness = createReadyHarness()
    const body = withToken(harness, { kind: ReportKind.ModeChanged, data: { from: 'idle', to: 'radial' } })
    receivePageTrace(harness.context, body)
    receivePageTrace(harness.context, body)
    expect(harness.store.read().trace.buffer.lines).toStrictEqual([])
    expect(harness.ports.console.printed).toStrictEqual([CONSOLE_LINE])
    harness.ports.clock.advance(ONE_LINE_PER_MINUTE_MS)
    receivePageTrace(harness.context, body)
    expect(harness.ports.console.printed).toStrictEqual([CONSOLE_LINE, CONSOLE_LINE])
  })

  it.each([
    ['a payload of the wrong shape', { kind: ReportKind.PanelPainted, data: { panelId: 'whitelist/list', durationMs: 'slow' } }],
    ['a payload with an extra key', { kind: ReportKind.PanelPainted, data: { ...PAINTED, extra: true } }],
    ['no payload', { kind: ReportKind.PanelPainted }],
    ['no kind', { data: PAINTED }],
    ['an inherited payload', Object.create({ kind: ReportKind.PanelPainted, data: PAINTED }) as object],
  ])('refuses %s', (_name, body) => {
    const harness = createReadyHarness()
    receivePageTrace(harness.context, withToken(harness, { ...body }))
    expect(harness.store.read().trace.buffer.lines).toStrictEqual([])
    expect(harness.ports.console.printed).toStrictEqual([CONSOLE_LINE])
  })

  it('ignores a body that is not an object, without a token, and logs the forgery', () => {
    const harness = createReadyHarness()
    receivePageTrace(harness.context, null)
    receivePageTrace(harness.context, { kind: ReportKind.PanelPainted, data: PAINTED })
    expect(tracedOfKind(harness, ReportKind.PanelPainted)).toStrictEqual([])
    expect(tracedOfKind(harness, ReportKind.ForgedCall).map((line) => line.data)).toStrictEqual([{ call: FromPage.Trace }])
  })

  it('records the origin of a message the page received, as a trace of the client journal', () => {
    const harness = createReadyHarness()
    receivePageTrace(harness.context, withToken(harness, { kind: ReportKind.MessageOrigin, data: ORIGIN }))
    expect(tracedOfKind(harness, ReportKind.MessageOrigin)).toStrictEqual([{ kind: ReportKind.MessageOrigin, at: harness.ports.clock.now(), data: ORIGIN }])
    expect(tracedOfKind(harness, ReportKind.PageError)).toStrictEqual([])
  })

  it.each([
    ['without a token', { kind: ReportKind.MessageOrigin, data: ORIGIN }],
    ['with a token that is not the session one', { kind: ReportKind.MessageOrigin, data: ORIGIN, [SESSION_TOKEN_FIELD]: WRONG_TOKEN }],
  ])('refuses a message origin trace %s, as a forged call', (_name, body) => {
    const harness = createReadyHarness()
    receivePageTrace(harness.context, body)
    expect(tracedOfKind(harness, ReportKind.MessageOrigin)).toStrictEqual([])
    expect(tracedOfKind(harness, ReportKind.ForgedCall).map((line) => line.data)).toStrictEqual([{ call: FromPage.Trace }])
  })

  it.each([
    ['an origin over its bound', { ...ORIGIN, origin: 'a'.repeat(MESSAGE_ORIGIN_MAX_LENGTH + 1) }],
    ['a source outside the vocabulary', { ...ORIGIN, source: 'window' }],
    ['a negative count of lost entries', { ...ORIGIN, lost: -1 }],
  ])('refuses a message origin trace with %s', (_name, data) => {
    const harness = createReadyHarness()
    receivePageTrace(harness.context, withToken(harness, { kind: ReportKind.MessageOrigin, data }))
    expect(harness.store.read().trace.buffer.lines).toStrictEqual([])
    expect(harness.ports.console.printed).toStrictEqual([CONSOLE_LINE])
  })
})
