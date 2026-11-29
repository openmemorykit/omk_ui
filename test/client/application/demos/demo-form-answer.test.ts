import { FormOutcome, ReplyKind, type Reply } from '@openmemorykit/ui/contract'
import { describe, expect, it } from 'vitest'
import { demoOwnerOf } from '../../../../src/client/application/demos/demo-catalog'
import { answerDemoReply } from '../../../../src/client/application/demos/demo-replies'
import { playDemo } from '../../../../src/client/application/demos/play-demo'
import { ToPage } from '../../../../src/protocol/to-page'
import { DemoName } from '../../../../src/shared/net/net-events'
import { ReportKind } from '../../../../src/shared/report/report-kind'
import { LOCAL_REPLIES } from '../../../fixtures/replies'
import { createReadyHarness, tracedOfKind } from '../use-case-harness'

const DEMO_OWNER = demoOwnerOf('whitelist')
const SUBMISSION_ID = 7
const NEW_PLAYER_PANEL = 'new-player'

const submitted: Reply = { ...LOCAL_REPLIES[ReplyKind.FormSubmitted], panelId: NEW_PLAYER_PANEL, submissionId: SUBMISSION_ID }

describe('answerDemoReply to a form submission', () => {
  it.each([DemoName.Form, DemoName.Keyboard])('resolves the form of the %s demo as accepted, for the page to settle', (demo) => {
    const harness = createReadyHarness()
    playDemo(harness.context, demo)
    answerDemoReply(harness.context, DEMO_OWNER, submitted)
    expect(harness.ports.nui.sentOfType(ToPage.ResolveForm)).toStrictEqual([
      { type: ToPage.ResolveForm, panelId: `${DEMO_OWNER}/${NEW_PLAYER_PANEL}`, submissionId: SUBMISSION_ID, result: { outcome: FormOutcome.Accepted } },
    ])
  })

  it('still writes the submission to the journal', () => {
    const harness = createReadyHarness()
    playDemo(harness.context, DemoName.Form)
    answerDemoReply(harness.context, DEMO_OWNER, submitted)
    expect(tracedOfKind(harness, ReportKind.DemoReply).map((line) => line.data)).toStrictEqual([{ owner: DEMO_OWNER, reply: ReplyKind.FormSubmitted }])
  })

  it('leaves the other replies without an answer', () => {
    const harness = createReadyHarness()
    playDemo(harness.context, DemoName.Form)
    answerDemoReply(harness.context, DEMO_OWNER, LOCAL_REPLIES[ReplyKind.ValueChanged])
    expect(harness.ports.nui.sentOfType(ToPage.ResolveForm)).toStrictEqual([])
  })

  it('answers nothing for a form that is no longer shown', () => {
    const harness = createReadyHarness()
    answerDemoReply(harness.context, DEMO_OWNER, submitted)
    expect(harness.ports.nui.sentOfType(ToPage.ResolveForm)).toStrictEqual([])
  })
})
