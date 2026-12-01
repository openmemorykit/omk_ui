import { describe, expect, it } from 'vitest'
import { traceForgedLocalEvent } from '../../../src/client/application/forged-local-event'
import { REPORT_TEXT_MAX_LENGTH } from '../../../src/shared/report/report-payloads'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { createReadyHarness, tracedOfKind } from './use-case-harness'

const EVENT = 'onResourceStop'
const CALLER = 'garage'
const HALF_PAIR = /\p{Cs}/u
const EMOJI = '\u{1F600}'

function tracedCall(caller: string): string | undefined {
  const harness = createReadyHarness()
  traceForgedLocalEvent(harness.context, EVENT, caller)
  return (tracedOfKind(harness, ReportKind.ForgedCall)[0]?.data as { readonly call: string } | undefined)?.call
}

describe('traceForgedLocalEvent', () => {
  it('names the event and its caller', () => {
    expect(tracedCall(CALLER)).toBe(`${EVENT} from ${CALLER}`)
  })

  it('cuts the line to the length the server accepts', () => {
    expect(tracedCall('g'.repeat(REPORT_TEXT_MAX_LENGTH + 1))).toHaveLength(REPORT_TEXT_MAX_LENGTH)
  })

  it('cuts it without leaving half of a surrogate pair at its end', () => {
    const room = REPORT_TEXT_MAX_LENGTH - `${EVENT} from `.length
    const call = tracedCall(`${'g'.repeat(room - 1)}${EMOJI}`)
    expect(call?.endsWith('g')).toBe(true)
    expect(HALF_PAIR.test(call ?? '')).toBe(false)
  })
})
