import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const FOLDERS = ['src', 'test', 'tools', 'preview', 'omk_ui']
const SOURCE_FILE = /\.(ts|vue|mjs|mts|lua|json)$/
const THIS_FILE = 'test/guards/no-internal-references.test.ts'
const REVIEW_NUMBER = /\((?:fin-[a-z-]+|[tmn]\d+b?)(?: of task \d+)?(?: (?:M|Nit)\d+)?\b[^)]*\)|\bD\d{1,2}\)|\b[mn]\d of (?:task \d+|the first milestone)|\bt\d+b? (?:M|Nit)\d+/
const MILESTONE_NUMBER = /\bmilestone \d|\bfirst milestone\b/

function filesOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    return entry.isDirectory() ? filesOf(path) : SOURCE_FILE.test(entry.name) && path !== THIS_FILE ? [path] : []
  })
}

function linesMatching(pattern: RegExp): string[] {
  return FOLDERS.flatMap(filesOf).flatMap((path) => readFileSync(path, 'utf8').split('\n').flatMap((line, index) => (pattern.test(line) ? [`${path}:${index + 1}`] : [])))
}

describe('the tracked source of a public repository', () => {
  it('cites no number of a review or of a task in a title or a comment: the reason stays, the number goes', () => {
    expect(linesMatching(REVIEW_NUMBER)).toStrictEqual([])
  })

  it('names no numbered milestone of the project plan in a title or a comment', () => {
    expect(linesMatching(MILESTONE_NUMBER)).toStrictEqual([])
  })
})
