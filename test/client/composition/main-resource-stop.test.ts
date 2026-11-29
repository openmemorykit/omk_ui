import { CallStatus, ContractErrorCode, KitExport, type CallResult } from '@openmemorykit/ui/contract'
import { afterEach, describe, expect, it } from 'vitest'
import { RESOURCE_STOP_EVENT } from '../../../src/client/infrastructure/resource-stop'
import { CommandKind, NetEvent } from '../../../src/shared/net/net-events'
import { ReportKind } from '../../../src/shared/report/report-kind'
import { callExport, ENGINE_CALLER, GARAGE, radialEntry, RESOURCE_NAME, reportKinds, sendFromServer, startClient, stopClient, triggerLocalEvent, type StartedClient } from './client-harness'

const QUOTA_ENTRIES = ['first', 'second']
const ENTRY_OVER_QUOTA = 'third'

function fillGarageQuota(client: StartedClient): void {
  QUOTA_ENTRIES.forEach((id) => callExport(client, KitExport.AddRadialEntry, radialEntry(id)))
  const refused = callExport(client, KitExport.AddRadialEntry, radialEntry(ENTRY_OVER_QUOTA)) as CallResult
  expect(refused.status === CallStatus.Refused ? refused.errors[0]?.code : null).toBe(ContractErrorCode.QuotaExceeded)
}

function turnJournalOn(client: StartedClient): void {
  sendFromServer(client, NetEvent.Trace, { kind: CommandKind.Trace, active: true })
}

afterEach(() => {
  stopClient()
})

describe('client main: onResourceStop', () => {
  it('gives the focus back to the game when the engine stops omk_ui itself', async () => {
    const client = await startClient()
    triggerLocalEvent(client, ENGINE_CALLER, RESOURCE_STOP_EVENT, RESOURCE_NAME)
    expect(client.natives.callsOf('SetNuiFocus')).toStrictEqual([[false, false]])
    expect(client.natives.callsOf('SetNuiFocusKeepInput')).toStrictEqual([[false]])
  })

  it('forgets what another resource held when the engine stops it', async () => {
    const client = await startClient()
    fillGarageQuota(client)
    triggerLocalEvent(client, ENGINE_CALLER, RESOURCE_STOP_EVENT, GARAGE)
    expect(callExport(client, KitExport.AddRadialEntry, radialEntry(ENTRY_OVER_QUOTA))).toStrictEqual({ status: CallStatus.Done })
  })

  it('keeps the focus and writes one ForgedCall line when another resource forges the stop of omk_ui', async () => {
    const client = await startClient()
    turnJournalOn(client)
    triggerLocalEvent(client, GARAGE, RESOURCE_STOP_EVENT, RESOURCE_NAME)
    expect(client.natives.callsOf('SetNuiFocus')).toStrictEqual([])
    expect(reportKinds(client)).not.toContain(ReportKind.FocusApplied)
    expect(reportKinds(client).filter((kind) => kind === ReportKind.ForgedCall)).toHaveLength(1)
  })

  it('keeps what a resource holds when another resource forges its stop', async () => {
    const client = await startClient()
    fillGarageQuota(client)
    triggerLocalEvent(client, GARAGE, RESOURCE_STOP_EVENT, GARAGE)
    const refused = callExport(client, KitExport.AddRadialEntry, radialEntry(ENTRY_OVER_QUOTA)) as CallResult
    expect(refused.status === CallStatus.Refused ? refused.errors[0]?.code : null).toBe(ContractErrorCode.QuotaExceeded)
  })
})
