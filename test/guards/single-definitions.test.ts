import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SOURCE_FOLDER = 'src'
const REPORT_LIMIT_LITERALS = /\b(2048|8192)\b/
const CLOSE_COMMAND_DECLARATION = /^export (type|interface) CloseCommand\b/m
const RESERVED_KEY_LIST_COPY = /getOwnPropertyNames\(Object\.prototype\)/

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    return entry.isDirectory() ? sourceFiles(path) : /\.(ts|vue)$/.test(entry.name) ? [path] : []
  })
}

function filesMatching(pattern: RegExp): string[] {
  return sourceFiles(SOURCE_FOLDER).filter((path) => pattern.test(readFileSync(path, 'utf8')))
}

describe('definitions that live in one place', () => {
  it('declares CloseCommand once, so the stack and the network never share the name', () => {
    expect(filesMatching(CLOSE_COMMAND_DECLARATION)).toStrictEqual(['src/client/domain/registry-stack.ts'])
  })

  it('lists the reserved object keys once, in reserved-keys.ts', () => {
    expect(filesMatching(RESERVED_KEY_LIST_COPY)).toStrictEqual(['src/shared/reserved-keys.ts'])
  })

  it('writes the 2048 and 8192 byte limits of a report once, in shared/report', () => {
    expect(filesMatching(REPORT_LIMIT_LITERALS)).toStrictEqual(['src/shared/report/report-limits.ts'])
  })
})
