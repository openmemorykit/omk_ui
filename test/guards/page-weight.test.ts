import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PageTraceKind } from '../../src/shared/report/page-trace-kind'
import { ReportKind } from '../../src/shared/report/report-kind'

const PAGE_FOLDER = 'src/page'
const WHOLE_REPORT_VOCABULARY = /^import \{[^}]*\bReportKind\b[^}]*\} from '[^']*report-kind'/m

function pageFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    return entry.isDirectory() ? pageFiles(path) : /\.(ts|vue)$/.test(entry.name) ? [path] : []
  })
}

describe('what the page ships', () => {
  it('imports the three report kinds it traces, not the whole report vocabulary of 28 kinds', () => {
    const importing = pageFiles(PAGE_FOLDER).filter((path) => WHOLE_REPORT_VOCABULARY.test(readFileSync(path, 'utf8')))
    expect(importing).toStrictEqual([])
  })

  it('traces only kinds the report vocabulary has, under the same names', () => {
    expect(Object.values(PageTraceKind).sort()).toStrictEqual([ReportKind.FormTimeout, ReportKind.PanelPainted, ReportKind.MessageOrigin].sort())
    expect(ReportKind.FormTimeout).toBe(PageTraceKind.FormTimeout)
    expect(ReportKind.PanelPainted).toBe(PageTraceKind.PanelPainted)
    expect(ReportKind.MessageOrigin).toBe(PageTraceKind.MessageOrigin)
  })
})
