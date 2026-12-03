import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const FIRST_ARGUMENT_INDEX = 2

export function firstArgument() {
  return process.argv[FIRST_ARGUMENT_INDEX] ?? ''
}

export function isMainModule(moduleUrl) {
  const entry = process.argv[1]
  if (entry === undefined) return false
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(moduleUrl))
  } catch {
    return false
  }
}
