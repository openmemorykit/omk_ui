import { describe, expect, it } from 'vitest'
import { CHAIN_PLAYER, createChain } from './chain-harness'

describe('chain on the client start', () => {
  it('announces the client ready to the server once, without a rejected event', () => {
    const chain = createChain()
    chain.settle()
    expect(chain.readySources).toStrictEqual([CHAIN_PLAYER])
    expect(chain.rejectedEvents).toStrictEqual([])
  })
})
