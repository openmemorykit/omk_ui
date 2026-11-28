import { CALL_DONE, KitExport } from '@openmemorykit/ui/contract'
import { describe, expect, it } from 'vitest'
import { handleContractCall } from '../../../src/client/application/contract-call'
import { ownerCallBlocker } from '../../../src/client/application/open-gate'
import { reserveForSelectedOwner, RESERVATION_MS } from '../../../src/client/application/reservation'
import { FixtureOwner } from '../../fixtures/owned'
import { LIST_PANEL } from '../../fixtures/panels'
import { createReadyHarness } from './use-case-harness'

describe('ownerCallBlocker', () => {
  it('only answers the question: it leaves an expired reservation in the gate', () => {
    const harness = createReadyHarness()
    reserveForSelectedOwner(harness.context, FixtureOwner.Whitelist)
    harness.ports.clock.advance(RESERVATION_MS)
    const gateBefore = harness.store.read().gate
    ownerCallBlocker(harness.context, FixtureOwner.Garage)
    expect(harness.store.read().gate).toBe(gateBefore)
  })

  it('lets another resource open once the reservation of the radial selection has expired', () => {
    const harness = createReadyHarness()
    reserveForSelectedOwner(harness.context, FixtureOwner.Whitelist)
    harness.ports.clock.advance(RESERVATION_MS)
    expect(handleContractCall(harness.context, KitExport.OpenPanel, FixtureOwner.Garage, [LIST_PANEL])).toBe(CALL_DONE)
  })
})
