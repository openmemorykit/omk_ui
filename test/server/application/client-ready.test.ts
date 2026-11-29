import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../../src/shared/config/config-schema'
import { clientReady } from '../../../src/server/application/client-ready'
import { playerDropped } from '../../../src/server/application/player-dropped'
import { serverStarted } from '../../../src/server/application/server-started'
import { CommandKind } from '../../../src/shared/net/net-events'
import { PLAYER_REPORT_BUCKET } from '../../../src/shared/report/report-bucket'
import { ABSENT_PLAYER, createServerHarness, OTHER_PLAYER, PLAYER } from './server-harness'

const TRACE_ON = { kind: CommandKind.Trace, active: true }
const BURST = PLAYER_REPORT_BUCKET.capacity
const LATE_PLAYER = 9
const SECOND = 1000
const BOTH_PLAYERS = 2

function withTraceOnStart(): ReturnType<typeof createServerHarness> {
  const harness = createServerHarness([])
  harness.ports.config.setReading({ config: { ...DEFAULT_CONFIG, trace: { onStart: true } }, warnings: [] })
  serverStarted(harness.context)
  harness.ports.players.join(LATE_PLAYER)
  return harness
}

describe('client ready', () => {
  it('turns the journal on for a player who arrives after a start with trace.onStart true, and tells his client', () => {
    const { ports, context } = withTraceOnStart()
    const before = ports.clients.sent.length
    clientReady(context, LATE_PLAYER)
    expect(context.traces.isActive(LATE_PLAYER)).toBe(true)
    expect(ports.clients.sent.slice(before)).toStrictEqual([{ target: LATE_PLAYER, command: TRACE_ON }])
    expect(ports.console.lines.some((line) => line.includes(`joueur ${LATE_PLAYER}`) && line.includes('Journal activé'))).toBe(true)
  })

  it('does the same for a player who arrives after trace on all', () => {
    const { ports, context } = createServerHarness([])
    context.traces.activateAll()
    ports.players.join(LATE_PLAYER)
    clientReady(context, LATE_PLAYER)
    expect(ports.clients.sentTo(LATE_PLAYER)).toStrictEqual([TRACE_ON])
  })

  it('leaves the journal cut for an arrival when nobody is traced', () => {
    const { ports, context } = createServerHarness([PLAYER])
    clientReady(context, PLAYER)
    expect(ports.clients.sent).toStrictEqual([])
    expect(context.traces.isActive(PLAYER)).toBe(false)
  })

  it('leaves the journal cut for an arrival once trace off all has been asked after the start', () => {
    const { ports, context } = withTraceOnStart()
    context.traces.deactivateAll()
    const before = ports.clients.sent.length
    clientReady(context, LATE_PLAYER)
    expect(ports.clients.sent).toHaveLength(before)
  })

  it('respects a player cut by hand while everybody is traced', () => {
    const { ports, context } = createServerHarness([PLAYER])
    context.traces.activateAll()
    context.traces.deactivate(PLAYER)
    clientReady(context, PLAYER)
    expect(ports.clients.sent).toStrictEqual([])
  })

  it('tells the client of a player traced one by one before his script was loaded', () => {
    const { ports, context } = createServerHarness([PLAYER])
    context.traces.activate(PLAYER)
    clientReady(context, PLAYER)
    expect(ports.clients.sentTo(PLAYER)).toStrictEqual([TRACE_ON])
  })

  it('ignores a source that is not a player of the server', () => {
    const { ports, context } = createServerHarness([PLAYER])
    context.traces.activateAll()
    clientReady(context, ABSENT_PLAYER)
    expect(ports.clients.sent).toStrictEqual([])
    expect(ports.console.lines).toStrictEqual([])
  })

  it('ignores a second announcement of the same source until he is dropped', () => {
    const { ports, context } = createServerHarness([PLAYER])
    context.traces.activateAll()
    clientReady(context, PLAYER)
    clientReady(context, PLAYER)
    expect(ports.clients.sentTo(PLAYER)).toStrictEqual([TRACE_ON])
    playerDropped(context, PLAYER)
    ports.players.drop(PLAYER)
    ports.players.join(PLAYER)
    clientReady(context, PLAYER)
    expect(ports.clients.sentTo(PLAYER)).toStrictEqual([TRACE_ON, TRACE_ON])
  })

  it('does not let a client re-arm his journal after the administrator cut it', () => {
    const { ports, context } = createServerHarness([PLAYER])
    context.traces.activateAll()
    clientReady(context, PLAYER)
    context.traces.deactivate(PLAYER)
    clientReady(context, PLAYER)
    expect(ports.clients.sentTo(PLAYER)).toStrictEqual([TRACE_ON])
    expect(context.traces.isActive(PLAYER)).toBe(false)
  })

  it('keeps one memory per player and forgets it when the player is dropped', () => {
    const { context } = createServerHarness([PLAYER, OTHER_PLAYER])
    clientReady(context, PLAYER)
    clientReady(context, OTHER_PLAYER)
    expect(context.readyClients.trackedCount).toBe(BOTH_PLAYERS)
    playerDropped(context, PLAYER)
    expect(context.readyClients.trackedCount).toBe(1)
  })

  it('holds a flood of announcements to the rate limit of the player, and keeps nothing for a player over it', () => {
    const { ports, context } = createServerHarness([PLAYER])
    context.traces.activateAll()
    for (let sent = 0; sent < BURST + BURST; sent += 1) clientReady(context, PLAYER)
    expect(ports.clients.sentTo(PLAYER)).toStrictEqual([TRACE_ON])
    expect(context.intake.trackedPlayerCount).toBe(1)
  })

  it('refuses a first announcement from a player whose rate limit is spent by other messages', () => {
    const { ports, context } = createServerHarness([PLAYER])
    context.traces.activateAll()
    for (let sent = 0; sent < BURST; sent += 1) context.intake.admit(PLAYER, ports.clock.now())
    clientReady(context, PLAYER)
    expect(ports.clients.sentTo(PLAYER)).toStrictEqual([])
    expect(context.readyClients.trackedCount).toBe(0)
    ports.clock.advance(SECOND)
    clientReady(context, PLAYER)
    expect(ports.clients.sentTo(PLAYER)).toStrictEqual([TRACE_ON])
  })
})
