import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUDGETS, checkScriptSizes, checkSizes, collectFiles, REPORT_VOCABULARY_MARKER } from '../../tools/sizes.mjs'
import { PageTraceKind } from '../../src/shared/report/page-trace-kind'
import { ReportKind } from '../../src/shared/report/report-kind'

interface Entry { readonly path: string; readonly data: Buffer }

const KILO = 1000
const SCRIPT_COUNT = 2
const MEASURES_PRINTED_AT_LEAST = 4
const MEASURED_CLIENT_SCRIPT_BYTES = 117_106
const MEASURED_SERVER_SCRIPT_BYTES = 62_963
const HEADROOM = 1.2
const PAGE_SCRIPT_KILO = 50
const PAGE_CSS_KILO = 10
const FONT_KILO = 30
const GZIP_MARGIN_KILO = 1
const SPEC_JS_KILO = 170
const SPEC_JS_GZIP_KILO = 60
const FONT_OVER_BYTES = 10
const PLAIN_FILE_BYTES = 2
const file = (path: string, bytes: number, fill = 'a'): Entry => ({ path, data: Buffer.alloc(bytes, fill) })
const noise = (path: string, bytes: number): Entry => ({ path, data: randomBytes(bytes) })
const text = (path: string, content: string): Entry => ({ path, data: Buffer.from(content) })
const baseline = (): Entry[] => [
  text('index.html', '<!doctype html>'),
  file('assets/index-1.js', PAGE_SCRIPT_KILO * KILO),
  file('assets/index-1.css', PAGE_CSS_KILO * KILO),
  file('fonts/alpha-latin-500-normal.woff2', FONT_KILO * KILO),
  file('fonts/alpha-latin-700-normal.woff2', FONT_KILO * KILO),
  file('fonts/beta-latin-500-normal.woff2', FONT_KILO * KILO),
  text('fonts/alpha-OFL.txt', 'licence'),
]
const errorsOf = (files: Entry[]): string[] => checkSizes(files).errors
const SCRIPT = join(process.cwd(), 'tools/sizes.mjs')
const scriptErrors = (files: Entry[]): string[] => checkScriptSizes(files).errors
const scripts = (client: number, server: number): Entry[] => [file('client.js', client), file('server.js', server)]

function deliveredLayout(): { readonly web: string; readonly dist: string } {
  const root = mkdtempSync(join(tmpdir(), 'omk-sizes-cli-'))
  const web = join(root, 'web')
  const dist = join(root, 'dist')
  mkdirSync(join(web, 'assets'), { recursive: true })
  mkdirSync(dist)
  writeFileSync(join(web, 'assets', 'a.js'), 'x')
  writeFileSync(join(dist, 'client.js'), 'x')
  writeFileSync(join(dist, 'server.js'), 'x')
  return { web, dist }
}

describe('tools/sizes', () => {
  it('budgets 170 kB of raw JS and 60 kB of gzip JS', () => {
    expect(BUDGETS.jsBytes).toBe(SPEC_JS_KILO * KILO)
    expect(BUDGETS.jsGzipBytes).toBe(SPEC_JS_GZIP_KILO * KILO)
  })

  it('caps the client script and the server script at their measured size plus 20 %, rounded up to the next kB', () => {
    expect(BUDGETS.clientScriptBytes).toBe(Math.ceil((MEASURED_CLIENT_SCRIPT_BYTES * HEADROOM) / KILO) * KILO)
    expect(BUDGETS.serverScriptBytes).toBe(Math.ceil((MEASURED_SERVER_SCRIPT_BYTES * HEADROOM) / KILO) * KILO)
  })

  it('accepts each script exactly at its cap and refuses one byte more, naming the file', () => {
    expect(scriptErrors(scripts(BUDGETS.clientScriptBytes, BUDGETS.serverScriptBytes))).toEqual([])
    expect(scriptErrors(scripts(BUDGETS.clientScriptBytes + 1, BUDGETS.serverScriptBytes)).join('\n')).toContain('dist/client.js')
    expect(scriptErrors(scripts(BUDGETS.clientScriptBytes, BUDGETS.serverScriptBytes + 1)).join('\n')).toContain('dist/server.js')
  })

  it('refuses a delivered folder that lacks a script, and prints one line per script', () => {
    expect(scriptErrors([file('client.js', 1)]).join('\n')).toContain('dist/server.js')
    expect(checkScriptSizes(scripts(1, 1)).report).toHaveLength(SCRIPT_COUNT)
  })

  it('accepts a build inside every budget and prints one line per measure', () => {
    const result = checkSizes(baseline())
    expect(result.errors).toEqual([])
    expect(result.report.length).toBeGreaterThanOrEqual(MEASURES_PRINTED_AT_LEAST)
  })

  it('writes its report and its errors in English, with the kB unit', () => {
    const base = baseline().filter((entry) => !entry.path.endsWith('.js') && !entry.path.endsWith('.css'))
    const inflated = [...base, file('assets/a.js', BUDGETS.jsBytes + 1), file('assets/a.css', BUDGETS.cssBytes + 1)]
    const result = checkSizes(inflated)
    expect(result.report).toContain('JS minified: 170.0 kB / 170.0 kB')
    expect(result.report).toContain('CSS minified: 30.0 kB / 30.0 kB')
    expect(result.report).toContain('fonts (licences included): 90.0 kB / 150.0 kB')
    expect(result.report).toContain('font families: 2 / 2')
    expect(result.errors).toContain('JS minified: 170.0 kB / 170.0 kB, over budget')
    expect(result.errors).toContain('CSS minified: 30.0 kB / 30.0 kB, over budget')
  })

  it('writes the script lines and the leak lines in English', () => {
    expect(checkScriptSizes(scripts(BUDGETS.clientScriptBytes + 1, 1)).report).toContain('dist/server.js: 0.0 kB / 76.0 kB')
    expect(scriptErrors(scripts(BUDGETS.clientScriptBytes + 1, 1))).toEqual(['dist/client.js: 141.0 kB / 141.0 kB, over budget'])
    expect(scriptErrors([file('client.js', 1)])).toEqual(['dist/server.js: missing from the delivered folder'])
    expect(errorsOf([...baseline(), text('assets/valibot.js', '~standard')])).toEqual(['assets/valibot.js contains ~standard (valibot in the delivered build)'])
  })

  it('writes the unreadable folder error in English', () => {
    const run = spawnSync('node', [SCRIPT, '/nonexistent-omk'], { encoding: 'utf8' })
    expect(run.status).toBe(1)
    expect(run.stderr).toBe('Unreadable folder: /nonexistent-omk\n')
  })

  it('sums the js of every file of assets', () => {
    const files = [...baseline(), file('assets/chunk-2.js', BUDGETS.jsBytes)]
    expect(errorsOf(files).join('\n')).toContain('JS')
  })

  it('accepts js exactly at the minified budget and refuses one byte more', () => {
    const base = baseline().filter((entry) => !entry.path.endsWith('.js'))
    expect(errorsOf([...base, file('assets/a.js', BUDGETS.jsBytes)])).toEqual([])
    expect(errorsOf([...base, file('assets/a.js', BUDGETS.jsBytes + 1)])).not.toEqual([])
  })

  it('refuses js over the gzip budget even when the minified size fits', () => {
    const base = baseline().filter((entry) => !entry.path.endsWith('.js'))
    const errors = errorsOf([...base, noise('assets/a.js', BUDGETS.jsGzipBytes + GZIP_MARGIN_KILO * KILO)])
    expect(errors.join('\n')).toContain('gzip')
  })

  it('accepts incompressible js under the gzip budget', () => {
    const base = baseline().filter((entry) => !entry.path.endsWith('.js'))
    expect(errorsOf([...base, noise('assets/a.js', BUDGETS.jsGzipBytes - GZIP_MARGIN_KILO * KILO)])).toEqual([])
  })

  it('refuses css over its budget and accepts it at the budget', () => {
    const base = baseline().filter((entry) => !entry.path.endsWith('.css'))
    expect(errorsOf([...base, file('assets/a.css', BUDGETS.cssBytes)])).toEqual([])
    expect(errorsOf([...base, file('assets/a.css', BUDGETS.cssBytes + 1)]).join('\n')).toContain('CSS')
  })

  it('refuses fonts over the byte budget, licences included', () => {
    const base = baseline().filter((entry) => !entry.path.startsWith('fonts/'))
    const fits = [file('fonts/alpha-latin-500-normal.woff2', BUDGETS.fontBytes - FONT_OVER_BYTES), text('fonts/alpha-OFL.txt', '0'.repeat(FONT_OVER_BYTES))]
    expect(errorsOf([...base, ...fits])).toEqual([])
    const over = [file('fonts/alpha-latin-500-normal.woff2', BUDGETS.fontBytes - FONT_OVER_BYTES), text('fonts/alpha-OFL.txt', '0'.repeat(FONT_OVER_BYTES + 1))]
    expect(errorsOf([...base, ...over]).join('\n')).toContain('fonts (licences included)')
  })

  it('refuses more than two font families', () => {
    const files = [...baseline(), file('fonts/gamma-latin-500-normal.woff2', KILO)]
    expect(errorsOf(files).join('\n')).toContain('font families')
  })

  it('counts a family once however many weights it has', () => {
    expect(errorsOf(baseline())).toEqual([])
  })

  it('refuses any file containing data-omk-preview', () => {
    const files = [...baseline(), text('assets/leak.js', 'x;document.body.dataset["data-omk-preview"]')]
    const errors = errorsOf(files)
    expect(errors.join('\n')).toContain('data-omk-preview')
    expect(errors.join('\n')).toContain('assets/leak.js')
  })

  it('refuses data-omk-preview in the html too', () => {
    expect(errorsOf([...baseline(), text('index.html', '<div data-omk-preview>')]).join('\n')).toContain('index.html')
  })

  it('refuses ~standard in assets', () => {
    const errors = errorsOf([...baseline(), text('assets/valibot.js', 'schema["~standard"]')])
    expect(errors.join('\n')).toContain('~standard')
  })

  it('refuses the whole report vocabulary in the page, found by a kind the page never traces (t3 M2)', () => {
    const errors = errorsOf([...baseline(), text('assets/index-2.js', `{ConfigApplied:"${REPORT_VOCABULARY_MARKER}"}`)])
    expect(errors).toEqual([`assets/index-2.js contains ${REPORT_VOCABULARY_MARKER} (the whole report vocabulary is in the delivered page)`])
  })

  it('looks for a kind of the report that the page does not trace', () => {
    expect(REPORT_VOCABULARY_MARKER).toBe(ReportKind.ConfigApplied)
    expect(Object.values(PageTraceKind)).not.toContain(REPORT_VOCABULARY_MARKER)
  })

  it('does not look for ~standard outside assets', () => {
    expect(errorsOf([...baseline(), text('index.html', '~standard')])).toEqual([])
  })

  it('collects files recursively with posix relative paths', () => {
    const root = mkdtempSync(join(tmpdir(), 'omk-sizes-'))
    mkdirSync(join(root, 'assets'))
    writeFileSync(join(root, 'index.html'), 'x')
    writeFileSync(join(root, 'assets', 'a.js'), 'yy')
    const collected = collectFiles(root).map((entry: Entry) => [entry.path, entry.data.length])
    expect(collected.sort()).toEqual([['assets/a.js', PLAIN_FILE_BYTES], ['index.html', 1]])
  })

  it('runs from the command line: prints the measures of the page and of the scripts, exits 1 over a budget', () => {
    const { web, dist } = deliveredLayout()
    const ok = spawnSync('node', [SCRIPT, web], { encoding: 'utf8' })
    expect(ok.status).toBe(0)
    expect(ok.stdout).toContain('JS')
    expect(ok.stdout).toContain('dist/client.js')
    writeFileSync(join(web, 'assets', 'b.js'), Buffer.alloc(BUDGETS.jsBytes))
    const bad = spawnSync('node', [SCRIPT, web], { encoding: 'utf8' })
    expect(bad.status).toBe(1)
    expect(bad.stderr).toContain('JS')
    writeFileSync(join(web, 'assets', 'b.js'), 'x')
    writeFileSync(join(dist, 'server.js'), Buffer.alloc(BUDGETS.serverScriptBytes + 1))
    const heavyServer = spawnSync('node', [SCRIPT, web], { encoding: 'utf8' })
    expect(heavyServer.status).toBe(1)
    expect(heavyServer.stderr).toContain('dist/server.js')
  })

  it('fails when the delivered scripts folder, the sibling dist of the page folder, is missing', () => {
    const { web, dist } = deliveredLayout()
    rmSync(dist, { recursive: true })
    const missing = spawnSync('node', [SCRIPT, web], { encoding: 'utf8' })
    expect(missing.status).toBe(1)
    expect(missing.stderr).toContain('dist/client.js')
  })

  it('fails when the folder does not exist', () => {
    expect(spawnSync('node', [join(process.cwd(), 'tools/sizes.mjs'), '/nonexistent-omk']).status).toBe(1)
  })
})
