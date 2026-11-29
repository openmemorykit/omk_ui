import { installNatives, type NativeRecorder } from '@openmemorykit/core/testing'
import { ContractVersion, IconName } from '@openmemorykit/ui/contract'
import { vi } from 'vitest'
import { FromPage } from '../../../src/protocol/from-page'
import { NetEvent } from '../../../src/shared/net/net-events'

export const RESOURCE_NAME = 'omk_ui'
export const KIT_VERSION = '9.9.9-test'
export const GARAGE = 'garage'
export const ENGINE_CALLER = ''
export const NET_REGISTRATION_FAILURE = 'net registration failed'

const MAIN_PATH = '../../../src/client/main'

type Handler = (...args: never[]) => unknown
type NuiCallback = (body: unknown, answerPage: (answer: unknown) => void) => void

export interface ClientRecords {
  readonly nuiCallbacks: Map<string, NuiCallback>
  readonly exportsByName: Map<string, Handler>
  readonly eventHandlers: Map<string, Handler>
}

export interface StartedClient extends ClientRecords {
  readonly natives: NativeRecorder
  readonly errors: unknown[][]
  readonly lines: string[]
}

interface HarnessWorld {
  started: StartedClient | null
  gameTime: number
  invokingResource: string
  failingNetEvent: string | null
}

const world: HarnessWorld = { started: null, gameTime: 0, invokingResource: GARAGE, failingNetEvent: null }

function installClientNatives(resourceName: string, records: ClientRecords): NativeRecorder {
  return installNatives({
    GetCurrentResourceName: () => resourceName,
    RegisterNuiCallback: (type: string, callback: NuiCallback) => void records.nuiCallbacks.set(type, callback),
    exports: (name: string, handler: Handler) => void records.exportsByName.set(name, handler),
    on: (name: string, handler: Handler) => void records.eventHandlers.set(name, handler),
    onNet: (name: string, handler: Handler) => {
      if (name === world.failingNetEvent) throw new Error(NET_REGISTRATION_FAILURE)
      records.eventHandlers.set(name, handler)
    },
    emit: () => undefined,
    emitNet: () => undefined,
    removeEventListener: () => undefined,
    GetInvokingResource: () => world.invokingResource,
    RegisterCommand: () => undefined,
    RegisterKeyMapping: () => undefined,
    TriggerEvent: () => undefined,
    setTick: () => 1,
    clearTick: () => undefined,
    setTimeout: () => 1,
    GetGameTimer: () => world.gameTime,
    GetConvar: (_name: string, fallback: string) => fallback,
    LoadResourceFile: () => null,
    GetResourceKvpString: () => null,
    SetResourceKvp: () => undefined,
    SendNuiMessage: () => undefined,
    SetNuiFocus: () => undefined,
    SetNuiFocusKeepInput: () => undefined,
    IsNuiFocusKeepingInput: () => false,
    GetControlInstructionalButton: () => '~INPUT_F1~',
    GetHashKey: () => 1,
  })
}

export async function startClient(resourceName = RESOURCE_NAME, onConfigRead: (records: ClientRecords) => void = () => undefined): Promise<StartedClient> {
  vi.resetModules()
  vi.stubGlobal('__OMK_VERSION__', KIT_VERSION)
  const errors: unknown[][] = []
  const lines: string[] = []
  world.gameTime = 0
  world.invokingResource = GARAGE
  vi.spyOn(console, 'error').mockImplementation((...line: unknown[]) => void errors.push(line))
  vi.spyOn(console, 'log').mockImplementation((line: unknown) => void lines.push(String(line)))
  const records: ClientRecords = { nuiCallbacks: new Map(), exportsByName: new Map(), eventHandlers: new Map() }
  const natives = installClientNatives(resourceName, records)
  Object.assign(globalThis.exports, { [RESOURCE_NAME]: { getConfig: () => (onConfigRead(records), {}) } })
  const started = { ...records, natives, errors, lines }
  world.started = started
  await import(MAIN_PATH)
  return started
}

export function stopClient(): void {
  world.failingNetEvent = null
  world.started?.natives.restore()
  world.started = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
}

export function failNetRegistration(event: NetEvent): void {
  world.failingNetEvent = event
}

export function advanceGameTime(elapsedMs: number): void {
  world.gameTime += elapsedMs
}

function invokeAs(caller: string, run: () => void): void {
  const previous = world.invokingResource
  world.invokingResource = caller
  try {
    run()
  } finally {
    world.invokingResource = previous
  }
}

export function sentToPage(client: StartedClient): readonly string[] {
  return client.natives.callsOf('SendNuiMessage').map(([json]) => (JSON.parse(String(json)) as { readonly type: string }).type)
}

export function callExport(client: StartedClient, name: string, ...args: unknown[]): unknown {
  const handler = client.exportsByName.get(name) as ((...values: unknown[]) => unknown) | undefined
  return handler?.(...args)
}

export function radialEntry(id: string): object {
  return { version: ContractVersion.V1, id, label: id, description: id, icon: IconName.List }
}

export function sendFromServer(client: StartedClient, event: NetEvent, command: object): void {
  invokeAs(ENGINE_CALLER, () => (client.eventHandlers.get(event) as ((payload: object) => void) | undefined)?.(command))
}

export function triggerLocalEvent(client: StartedClient, caller: string, event: string, ...args: unknown[]): void {
  invokeAs(caller, () => (client.eventHandlers.get(event) as ((...values: unknown[]) => void) | undefined)?.(...args))
}

export function reportKinds(client: StartedClient): readonly unknown[] {
  return client.natives.callsOf('emitNet').filter(([name]) => name === NetEvent.Report).map(([, envelope]) => (envelope as { readonly kind: unknown }).kind)
}

export function becomeReady(client: StartedClient): void {
  client.nuiCallbacks.get(FromPage.Ready)?.({ type: FromPage.Ready }, () => undefined)
}
