import { OpenBlocker } from '@openmemorykit/ui/contract'
import { describe, expect, it } from 'vitest'
import { ONE_LINE_PER_MINUTE_MS } from '../../src/client/application/trace'
import { OmkSubcommand } from '../../src/server/application/omk-subcommand'
import { ReportKind } from '../../src/shared/report/report-kind'
import { CHAIN_PLAYER, createChain, type Chain } from './chain-harness'

const PLAYER = String(CHAIN_PLAYER)
const FIVE_PRESSES = 5
const REPEATED_PRESSES = 4

function pressRadial(chain: Chain, times: number): void {
  Array.from({ length: times }).forEach(() => {
    chain.kit.radialPress()
    chain.settle()
  })
}

describe('chain on an opening refused again and again', () => {
  it('journals one refusal line for five identical presses, then counts the four others on the console', () => {
    const chain = createChain()
    chain.command(OmkSubcommand.Trace, 'on', PLAYER)
    pressRadial(chain, FIVE_PRESSES)
    expect(chain.reportsToServer.filter((report) => report.kind === ReportKind.OpenRefused).map((report) => report.data)).toStrictEqual([{ reason: OpenBlocker.NoRadialEntry }])
    expect(chain.client.console.printed).toStrictEqual([])
    chain.client.clock.advance(ONE_LINE_PER_MINUTE_MS)
    pressRadial(chain, 1)
    expect(chain.client.console.printed).toStrictEqual([`[omk_ui] ${ReportKind.OpenRefused} {"reason":"${OpenBlocker.NoRadialEntry}"} ×${REPEATED_PRESSES}`])
  })
})
