import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const ORIGIN_JOURNAL = 'src/page/infrastructure/host/origin-journal.ts'
const PAGE_ERROR_CONSTRUCTION = /\bpageErrorMessage\b|\bPageError\b|page-errors/

describe('what the origin journal sends', () => {
  it('builds no page error: the origin of a message is a trace, not an error', () => {
    expect(readFileSync(ORIGIN_JOURNAL, 'utf8')).not.toMatch(PAGE_ERROR_CONSTRUCTION)
  })
})
