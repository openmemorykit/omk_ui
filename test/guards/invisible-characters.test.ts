import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const FOLDERS = ['src', 'test', 'tools']
const SOURCE_FILE = /\.(ts|vue|mjs|mts|lua|json)$/
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/u

function filesOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    return entry.isDirectory() ? filesOf(path) : SOURCE_FILE.test(entry.name) ? [path] : []
  })
}

describe('source files', () => {
  it('hold no invisible or direction-changing character: write it as an escape instead', () => {
    const offending = FOLDERS.flatMap(filesOf).filter((path) => INVISIBLE.test(readFileSync(path, 'utf8')))
    expect(offending).toStrictEqual([])
  })
})
