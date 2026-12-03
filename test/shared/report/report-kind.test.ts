import { describe, expect, it } from 'vitest'
import { ReportKind } from '../../../src/shared/report/report-kind'

const MEMBER_COUNT = 28
const CONFIRM_ASKED = 'confirmAsked'
const DEMO_REPLY = 'demoReply'

describe('report kind', () => {
  it('has the 28 members of the vocabulary with distinct values', () => {
    const values = Object.values(ReportKind)
    expect(values).toHaveLength(MEMBER_COUNT)
    expect(new Set(values).size).toBe(MEMBER_COUNT)
  })

  it('carries the answer of an ask, added by D5', () => {
    expect(ReportKind.ConfirmAsked).toBe(CONFIRM_ASKED)
  })

  it('carries the reply to a demo owner, diverted from the exports by D3', () => {
    expect(ReportKind.DemoReply).toBe(DEMO_REPLY)
  })

  it('carries the intents the client sends to the page, added by the 7b task', () => {
    expect(ReportKind.Intent).toBe('intent')
  })

  it('carries the origin of the messages the page receives, a trace since the 14th task of milestone 6', () => {
    expect(ReportKind.MessageOrigin).toBe('messageOrigin')
  })

  it('names each value after its member in camel case', () => {
    for (const [member, value] of Object.entries(ReportKind)) {
      expect(value).toBe(member.charAt(0).toLowerCase() + member.slice(1))
    }
  })
})
