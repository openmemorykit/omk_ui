import { describe, expect, it } from 'vitest'
import { ReadyClients } from '../../../src/server/application/ready-clients'
import { OTHER_PLAYER, PLAYER } from './server-harness'

describe('ready clients', () => {
  it('says whether an announcement is the first of its player', () => {
    const clients = new ReadyClients()
    expect(clients.markAnnounced(PLAYER)).toBe(true)
    expect(clients.markAnnounced(PLAYER)).toBe(false)
    expect(clients.markAnnounced(OTHER_PLAYER)).toBe(true)
  })

  it('lets a player announce again once forgotten', () => {
    const clients = new ReadyClients()
    clients.markAnnounced(PLAYER)
    clients.forget(PLAYER)
    expect(clients.markAnnounced(PLAYER)).toBe(true)
  })
})
