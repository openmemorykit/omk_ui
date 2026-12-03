export class ReadyClients {
  private readonly announced = new Set<number>()

  get trackedCount(): number {
    return this.announced.size
  }

  markAnnounced(player: number): boolean {
    if (this.announced.has(player)) return false
    this.announced.add(player)
    return true
  }

  forget(player: number): void {
    this.announced.delete(player)
  }
}
