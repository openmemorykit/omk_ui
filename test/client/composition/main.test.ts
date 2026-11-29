import { ContractVersion, KitExport } from '@openmemorykit/ui/contract'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RESOURCE_STOP_EVENT } from '../../../src/client/infrastructure/resource-stop'
import { FromPage } from '../../../src/protocol/from-page'
import { Intent } from '../../../src/protocol/intents'
import { ToPage } from '../../../src/protocol/to-page'
import { CommandKind, NetEvent } from '../../../src/shared/net/net-events'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { KEYED_NOTIFICATION } from '../../fixtures/surfaces'
import {
  advanceGameTime, becomeReady, callExport, failNetRegistration, KIT_VERSION, NET_REGISTRATION_FAILURE, RESOURCE_NAME, reportKinds, sendFromServer, sentToPage, startClient, stopClient,
} from './client-harness'

const WRONG_NAME = 'omk_ui_copy'
const PAGE_CALLBACK_COUNT = Object.values(FromPage).length
const VERSION_EXPORT = 'version'
const KIT_MODULE = '../../../src/client/application/client-kit'
const GLYPHS_COMMAND = 'omk_glyphs'
const SEND_NUI_NATIVE = 'SendNuiMessage'
const EMIT_NATIVE = 'emit'
const READY_EVENT = 'omk_ui:ready'
const KEY_MAPPING_COUNT = 2
const GLYPH_SET_ARGUMENT = 'xbox'
const SNAPSHOT_TIMER_MS = 2001
const SNAPSHOT_REQUEST_ID = 5
const RELOAD_DELAY_MS = 1000
const RELOADED_BOOT_COUNT = 2
const FIRST_EARLY_FAILURE = 'first early message failed'

afterEach(() => {
  vi.doUnmock(KIT_MODULE)
  stopClient()
})

describe('client main', () => {
  it('refuses to start under another folder name with one line, registering nothing', async () => {
    const client = await startClient(WRONG_NAME)
    expect(client.errors).toHaveLength(1)
    expect(String(client.errors[0]?.[0])).toContain(`${RESOURCE_NAME} refuses to start`)
    expect(String(client.errors[0]?.[0])).toContain(WRONG_NAME)
    expect(client.natives.callsOf('RegisterNuiCallback')).toStrictEqual([])
    expect(client.exportsByName.size).toBe(0)
    expect(client.natives.calls.map((call) => call.name)).toStrictEqual(['GetCurrentResourceName'])
  })

  it('registers one NUI callback per page message right after the name check, before any other native', async () => {
    const client = await startClient()
    const names = client.natives.calls.map((call) => call.name)
    expect(names.slice(0, PAGE_CALLBACK_COUNT + 1)).toStrictEqual(['GetCurrentResourceName', ...Object.values(FromPage).map(() => 'RegisterNuiCallback')])
    expect([...client.nuiCallbacks.keys()]).toStrictEqual(Object.values(FromPage))
    expect(client.errors).toStrictEqual([])
  })

  it('replays a ready the page sent before the kit was built', async () => {
    const client = await startClient(RESOURCE_NAME, (records) => records.nuiCallbacks.get(FromPage.Ready)?.({ type: FromPage.Ready }, () => undefined))
    expect(sentToPage(client)).toContain(ToPage.Boot)
  })

  it('replays an early ready after the key mappings and the exports exist, and announces omk_ui:ready after the exports', async () => {
    const client = await startClient(RESOURCE_NAME, (records) => records.nuiCallbacks.get(FromPage.Ready)?.({ type: FromPage.Ready }, () => undefined))
    const names = client.natives.calls.map((call) => call.name)
    const bootAt = client.natives.calls.findIndex((call) => call.name === SEND_NUI_NATIVE && String(call.args[0]).includes(ToPage.Boot))
    const readyAt = client.natives.calls.findIndex((call) => call.name === EMIT_NATIVE && call.args[0] === READY_EVENT)
    expect(bootAt).toBeGreaterThan(names.lastIndexOf('RegisterKeyMapping'))
    expect(bootAt).toBeGreaterThan(names.lastIndexOf('exports'))
    expect(readyAt).toBeGreaterThan(names.lastIndexOf('exports'))
  })

  it('announces omk_ui:ready at the first Boot only, not at a page reload', async () => {
    const client = await startClient()
    const announcements = (): number => client.natives.callsOf(EMIT_NATIVE).filter(([name]) => name === READY_EVENT).length
    becomeReady(client)
    advanceGameTime(RELOAD_DELAY_MS)
    becomeReady(client)
    expect(sentToPage(client).filter((type) => type === ToPage.Boot)).toHaveLength(RELOADED_BOOT_COUNT)
    expect(announcements()).toBe(1)
  })

  it('registers the exports, which answer with the kit version', async () => {
    const client = await startClient()
    expect(callExport(client, VERSION_EXPORT)).toStrictEqual({ kit: KIT_VERSION, contract: [ContractVersion.V1] })
    expect([...client.exportsByName.keys()]).toEqual(expect.arrayContaining(Object.values(KitExport)))
  })

  it('registers the two key mappings and the omk_glyphs command', async () => {
    const client = await startClient()
    expect(client.natives.callsOf('RegisterKeyMapping')).toHaveLength(KEY_MAPPING_COUNT)
    expect(client.natives.callsOf('RegisterCommand').map(([name]) => name)).toContain(GLYPHS_COMMAND)
  })

  it('changes the glyph set when the omk_glyphs command runs', async () => {
    const client = await startClient()
    const glyphs = client.natives.callsOf('RegisterCommand').find(([name]) => name === GLYPHS_COMMAND)
    ;(glyphs?.[1] as (source: number, args: string[]) => void)(0, [GLYPH_SET_ARGUMENT])
    expect(sentToPage(client)).toContain(ToPage.GlyphSet)
  })

  it('answers a snapshot command without the page once the two-second timer fires', async () => {
    const client = await startClient()
    becomeReady(client)
    sendFromServer(client, NetEvent.Command, { kind: CommandKind.Snapshot, requestId: SNAPSHOT_REQUEST_ID })
    const timer = client.natives.callsOf('setTimeout').find(([, delayMs]) => delayMs === SNAPSHOT_TIMER_MS)
    expect(timer).toBeDefined()
    expect(reportKinds(client)).not.toContain(ReportKind.Snapshot)
    advanceGameTime(SNAPSHOT_TIMER_MS)
    ;(timer?.[0] as () => void)()
    expect(reportKinds(client)).toContain(ReportKind.Snapshot)
  })

  it('moves the page when the server sends a command event', async () => {
    const client = await startClient()
    becomeReady(client)
    sendFromServer(client, NetEvent.Command, { kind: CommandKind.Intent, intent: Intent.Down, count: 1 })
    expect(sentToPage(client)).toContain(ToPage.Intent)
  })

  it('shows the notification of a server notify event on the page', async () => {
    const client = await startClient()
    becomeReady(client)
    sendFromServer(client, NetEvent.Notify, { kind: CommandKind.Notify, notification: KEYED_NOTIFICATION })
    expect(sentToPage(client)).toContain(ToPage.Notify)
  })

  it('announces the client ready once at start, with no payload', async () => {
    const client = await startClient()
    expect(client.natives.callsOf('emitNet')).toStrictEqual([[NetEvent.ClientReady, undefined]])
  })

  it('sends the lines held back to the server once a server trace event turns the journal on', async () => {
    const client = await startClient()
    callExport(client, KitExport.AddRadialEntry, {})
    expect(reportKinds(client)).toStrictEqual([])
    sendFromServer(client, NetEvent.Trace, { kind: CommandKind.Trace, active: true })
    expect(reportKinds(client)).toContain(ReportKind.ContractRefused)
  })

  it('keeps the exports and the key mappings when the first replayed page message throws, and reports it', async () => {
    const messages: string[] = []
    const kit = { pageMessage: (type: string) => { messages.push(type); if (messages.length === 1) throw new Error(FIRST_EARLY_FAILURE) } }
    vi.doMock(KIT_MODULE, () => ({ createClientKit: () => kit }))
    const client = await startClient(RESOURCE_NAME, (records) => {
      records.nuiCallbacks.get(FromPage.Ready)?.({ type: FromPage.Ready }, () => undefined)
      records.nuiCallbacks.get(FromPage.Snapshot)?.({ type: FromPage.Snapshot }, () => undefined)
    })
    expect(messages).toStrictEqual([FromPage.Ready, FromPage.Snapshot])
    expect(client.lines.filter((line) => line.includes(FIRST_EARLY_FAILURE))).toHaveLength(1)
    expect([...client.exportsByName.keys()]).toEqual(expect.arrayContaining(Object.values(KitExport)))
    expect(client.natives.callsOf('RegisterKeyMapping')).toHaveLength(KEY_MAPPING_COUNT)
  })

  it('keeps the other registrations and replays the early ready when one server event cannot be registered', async () => {
    failNetRegistration(NetEvent.Trace)
    const client = await startClient(RESOURCE_NAME, (records) => records.nuiCallbacks.get(FromPage.Ready)?.({ type: FromPage.Ready }, () => undefined))
    expect(client.lines.filter((line) => line.includes(NET_REGISTRATION_FAILURE))).toHaveLength(1)
    expect([...client.eventHandlers.keys()]).toEqual(expect.arrayContaining([NetEvent.Notify, NetEvent.Command, RESOURCE_STOP_EVENT]))
    expect(sentToPage(client)).toContain(ToPage.Boot)
  })

  it('reports a failure while building the kit with one line instead of throwing', async () => {
    vi.doMock(KIT_MODULE, () => ({ createClientKit: () => { throw new Error(FIRST_EARLY_FAILURE) } }))
    const client = await startClient()
    expect(client.lines.filter((line) => line.includes(FIRST_EARLY_FAILURE))).toHaveLength(1)
  })
})
