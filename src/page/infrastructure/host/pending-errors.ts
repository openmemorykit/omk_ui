import type { FromPageMessage } from '../../../protocol/from-page'

const START = 0

export interface PendingErrors {
  readonly add: (message: FromPageMessage) => boolean
  readonly flush: () => void
}

export function createPendingErrors(post: (message: FromPageMessage) => void, capacity: number): PendingErrors {
  const pending: FromPageMessage[] = []
  return {
    add(message) {
      if (pending.length >= capacity) return false
      pending.push(message)
      return true
    },
    flush: () => pending.splice(START).forEach(post),
  }
}
