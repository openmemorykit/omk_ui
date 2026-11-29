import { afterEach, describe, expect, it, vi } from 'vitest'
import { NetEvent } from '../../../src/shared/net/net-events'
import { registerClientReadyEvent } from '../../../src/server/infrastructure/client-ready-event'
import { PLAYER } from '../application/server-harness'
import { installServerEventNatives, type ServerEventNatives } from './server-event-natives'

const CONSOLE = 0
const LOCAL_TRIGGER = ''

let natives: ServerEventNatives | null = null

function installClientReadyEvent(clientReady: (source: number) => void, failures: unknown[][] = []): ServerEventNatives {
  const installed = installServerEventNatives()
  natives = installed
  registerClientReadyEvent(clientReady, (operation, failure) => failures.push([operation, failure]))
  return installed
}

afterEach(() => {
  natives?.recorder.restore()
  natives = null
  vi.unstubAllGlobals()
})

describe('client ready event omk_ui:clientReady', () => {
  it('listens to omk_ui:clientReady from the network', () => {
    const installed = installClientReadyEvent(() => undefined)
    expect(installed.recorder.callsOf('onNet').map(([name]) => name)).toStrictEqual([NetEvent.ClientReady])
  })

  it('hands the source of a player to the handler, whatever payload came with it', () => {
    const received: number[] = []
    const installed = installClientReadyEvent((source) => received.push(source))
    installed.trigger(NetEvent.ClientReady, PLAYER)
    installed.trigger(NetEvent.ClientReady, PLAYER, { forged: true })
    expect(received).toStrictEqual([PLAYER, PLAYER])
  })

  it('refuses a source that is not a player (console, or a local trigger by another resource)', () => {
    const received: number[] = []
    const failures: unknown[][] = []
    const installed = installClientReadyEvent((source) => received.push(source), failures)
    installed.trigger(NetEvent.ClientReady, LOCAL_TRIGGER)
    installed.trigger(NetEvent.ClientReady, CONSOLE)
    expect(received).toStrictEqual([])
    expect(failures).toStrictEqual([])
  })

  it('keeps a failing handler inside the event handler and reports it', () => {
    const failure = new Error('client ready failed')
    const failures: unknown[][] = []
    const installed = installClientReadyEvent(() => {
      throw failure
    }, failures)
    expect(() => installed.trigger(NetEvent.ClientReady, PLAYER)).not.toThrow()
    expect(failures).toStrictEqual([[NetEvent.ClientReady, failure]])
  })
})
