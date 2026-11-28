import { describe, expect, it } from 'vitest'
import { READY_INTERVAL_MS } from '../../src/client/application/boot-page'
import { FromPage } from '../../src/protocol/from-page'
import { UiMode } from '../../src/protocol/page-vocabulary'
import { createChain } from './chain-harness'

const READY_ANNOUNCED_ONCE = 1
const BOOTS_AFTER_ONE_RELOAD = 2

describe('chain across a page reload', () => {
  it('announces omk_ui:ready at the first Boot only, and boots the reloaded page again', () => {
    const chain = createChain()
    expect(chain.client.events.readyCount).toBe(READY_ANNOUNCED_ONCE)
    chain.client.clock.advance(READY_INTERVAL_MS)
    chain.kit.pageMessage(FromPage.Ready, { type: FromPage.Ready })
    chain.settle()
    expect(chain.client.nui.boots).toHaveLength(BOOTS_AFTER_ONE_RELOAD)
    expect(chain.client.events.readyCount).toBe(READY_ANNOUNCED_ONCE)
    expect(chain.store.state().mode).toBe(UiMode.Idle)
  })
})
