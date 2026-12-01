import { FormOutcome, ReplyKind } from '@openmemorykit/ui/contract'
import { describe, expect, it } from 'vitest'
import { DEMO_OWNERS, demoOwnerOf } from '../../src/client/application/demos/demo-catalog'
import { FromPage } from '../../src/protocol/from-page'
import { InputSource, Intent } from '../../src/protocol/intents'
import french from '../../omk_ui/locales/fr.json'
import { UiMode } from '../../src/protocol/page-vocabulary'
import { ToPage } from '../../src/protocol/to-page'
import { OmkSubcommand } from '../../src/server/application/omk-subcommand'
import { DemoName } from '../../src/shared/net/net-events'
import { ReportKind } from '../../src/shared/report/report-kind'
import { CHAIN_PLAYER, createChain, type Chain } from './chain-harness'

const PLAYER = String(CHAIN_PLAYER)
const frenchIntentLine = french['log.report.intent'].replace('{details}', 'intent=down, source=console, seq=1')
const PROMPT_HOLD_DONE_MS = 2000
const TOAST_COUNT = 6
const RADIAL_SECTOR_COUNT = 5

type DemoAction = (chain: Chain) => void

function sendIntent(intent: Intent): DemoAction {
  return (chain) => void chain.command(OmkSubcommand.Intent, PLAYER, intent)
}

function selectFirstRadialSector(chain: Chain): void {
  chain.kit.radialPress()
  chain.settle()
  chain.kit.radialRelease()
  chain.settle()
  expect(chain.store.state().mode).toBe(UiMode.Radial)
  sendIntent(Intent.Confirm)(chain)
}

function holdThePrompt(chain: Chain): void {
  chain.kit.interactPress()
  chain.settle()
  chain.client.clock.advance(PROMPT_HOLD_DONE_MS)
  chain.kit.pumpFrame()
  chain.kit.interactRelease()
  chain.settle()
}

interface DemoExpectation {
  readonly demo: DemoName
  readonly act: DemoAction
  readonly pageReplyKinds: readonly ReplyKind[]
  readonly journalReplyKinds: readonly ReplyKind[]
}

const NO_REPLIES: readonly ReplyKind[] = []

const DEMO_EXPECTATIONS: readonly DemoExpectation[] = [
  { demo: DemoName.Radial, act: selectFirstRadialSector, pageReplyKinds: [ReplyKind.RadialSelected], journalReplyKinds: [ReplyKind.RadialSelected] },
  { demo: DemoName.List, act: sendIntent(Intent.Confirm), pageReplyKinds: [ReplyKind.ValueChanged], journalReplyKinds: [ReplyKind.ValueChanged] },
  { demo: DemoName.LongList, act: sendIntent(Intent.Confirm), pageReplyKinds: [ReplyKind.ItemSelected], journalReplyKinds: [ReplyKind.ItemSelected] },
  { demo: DemoName.Form, act: sendIntent(Intent.Back), pageReplyKinds: [ReplyKind.PanelClosed], journalReplyKinds: [ReplyKind.PanelClosed] },
  { demo: DemoName.Confirm, act: sendIntent(Intent.Back), pageReplyKinds: [ReplyKind.ConfirmAnswered], journalReplyKinds: [ReplyKind.ConfirmAnswered] },
  { demo: DemoName.Keyboard, act: sendIntent(Intent.Back), pageReplyKinds: [ReplyKind.PanelClosed], journalReplyKinds: [ReplyKind.PanelClosed] },
  { demo: DemoName.Toasts, act: () => undefined, pageReplyKinds: NO_REPLIES, journalReplyKinds: NO_REPLIES },
  { demo: DemoName.Prompt, act: holdThePrompt, pageReplyKinds: NO_REPLIES, journalReplyKinds: [ReplyKind.PromptCompleted] },
]

function demoChain(demo: DemoName): Chain {
  const chain = createChain()
  chain.command(OmkSubcommand.Trace, 'on', PLAYER)
  chain.command(OmkSubcommand.Demo, PLAYER, demo)
  return chain
}

function journalReplyKinds(chain: Chain): readonly ReplyKind[] {
  return chain.reportsToServer.flatMap((report) => (report.kind === ReportKind.DemoReply ? [report.data.reply] : []))
}

describe('client, page and server chain on the eight demos', () => {
  it('carries every server command through the net event schemas, which reject none', () => {
    const chain = demoChain(DemoName.Radial)
    selectFirstRadialSector(chain)
    expect(chain.server.clients.sentTo(CHAIN_PLAYER).length).toBeGreaterThan(0)
    expect(chain.rejectedEvents).toStrictEqual([])
  })

  it('boots the page once after its ready, with the session token on every page message', () => {
    const chain = createChain()
    expect(chain.client.nui.boots).toHaveLength(1)
    expect(chain.reportsToServer.filter((report) => report.kind === ReportKind.ForgedCall)).toStrictEqual([])
  })

  it.each(DEMO_EXPECTATIONS)('plays demo $demo and answers its replies in the journal, never through a resource', ({ demo, act, pageReplyKinds, journalReplyKinds: expectedJournalKinds }) => {
    const chain = demoChain(demo)
    act(chain)
    expect(chain.client.replies.attempts).toStrictEqual([])
    expect(chain.pageReplies.every((reply) => DEMO_OWNERS.has(reply.owner))).toBe(true)
    expect(chain.pageReplies.map((reply) => reply.reply.kind)).toStrictEqual(pageReplyKinds)
    expect(journalReplyKinds(chain)).toStrictEqual(expectedJournalKinds)
    expect(chain.reportsToServer.filter((report) => report.kind === ReportKind.ReplyUndelivered)).toStrictEqual([])
    expect(chain.reportsToServer.filter((report) => report.kind === ReportKind.ContractRefused || report.kind === ReportKind.CallLimited)).toStrictEqual([])
  })

  it('answers the submission of the form demo with an acceptance, which the page receives', () => {
    const chain = demoChain(DemoName.Form)
    const owner = demoOwnerOf('whitelist')
    const submission = { kind: ReplyKind.FormSubmitted, panelId: `${owner}/new-player`, submissionId: 1, values: { identifier: 'license:3fa09c11d7', alias: 'Alex', role: 'player' } }
    chain.kit.pageMessage(FromPage.Event, { sessionToken: chain.client.nui.boots.at(-1)?.sessionToken, event: { stack: null, replies: [{ owner, reply: submission }] } })
    chain.settle()
    expect(journalReplyKinds(chain)).toStrictEqual([ReplyKind.FormSubmitted])
    expect(chain.client.nui.sentOfType(ToPage.ResolveForm).map(({ panelId, submissionId, result }) => [panelId, submissionId, result])).toStrictEqual([[submission.panelId, 1, { outcome: FormOutcome.Accepted }]])
    expect(chain.reportsToServer.filter((report) => report.kind === ReportKind.ContractRefused)).toStrictEqual([])
  })

  it('writes the intent of the console to the journal, with its source and sequence number', () => {
    const chain = demoChain(DemoName.List)
    sendIntent(Intent.Down)(chain)
    const intents = chain.reportsToServer.filter((report) => report.kind === ReportKind.Intent)
    expect(intents.map((report) => report.data)).toStrictEqual([{ intent: Intent.Down, source: InputSource.Console, seq: 1 }])
    expect(chain.server.console.lines.some((line) => line.includes(frenchIntentLine))).toBe(true)
  })

  it('opens the whitelist list of the radial demo when a sector is selected', () => {
    const chain = demoChain(DemoName.Radial)
    expect(chain.client.nui.sentOfType(ToPage.RadialEntries).at(-1)?.entries).toHaveLength(RADIAL_SECTOR_COUNT)
    selectFirstRadialSector(chain)
    expect(chain.client.nui.sentOfType(ToPage.OpenPanel)).toHaveLength(1)
    expect(chain.store.state().mode).toBe(UiMode.Panels)
  })

  it('shows every toast of the toasts demo on the page', () => {
    const chain = demoChain(DemoName.Toasts)
    const toasts = chain.store.state().toasts
    expect(toasts.visible.length + toasts.waiting.length + toasts.dropped).toBe(TOAST_COUNT)
  })
})
