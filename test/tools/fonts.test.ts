import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { copyFonts, licenseName } from '../../tools/fonts.mjs'

const MISSING_FILES = 4

const manifest = {
  alpha: { cssName: 'Alpha', package: '@scope/alpha', weights: { '500': 'alpha-latin-500-normal.woff2' } },
  beta: { cssName: 'Beta', package: '@scope/beta', weights: { '700': 'beta-latin-700-normal.woff2' } },
}

type Manifest = typeof manifest

function writeSources(listed: Manifest, modules: string): void {
  for (const family of Object.values(listed)) {
    const files = join(modules, family.package, 'files')
    mkdirSync(files, { recursive: true })
    writeFileSync(join(modules, family.package, 'LICENSE'), `licence ${family.cssName}`)
    for (const name of [...Object.values(family.weights), 'x-latin-ext-500-normal.woff2', 'x-latin-500-normal.woff']) {
      writeFileSync(join(files, name), name)
    }
  }
}

function fakeSources(): string {
  const root = mkdtempSync(join(tmpdir(), 'omk-fonts-src-'))
  writeSources(manifest, root)
  return root
}

describe('tools/fonts', () => {
  it('copies only the listed latin files and one OFL text per family', () => {
    const target = join(mkdtempSync(join(tmpdir(), 'omk-fonts-out-')), 'fonts')
    const result = copyFonts(manifest, fakeSources(), target)
    expect(result.missing).toEqual([])
    expect(readdirSync(target).sort()).toEqual(['alpha-OFL.txt', 'alpha-latin-500-normal.woff2', 'beta-OFL.txt', 'beta-latin-700-normal.woff2'])
    expect(readFileSync(join(target, 'alpha-OFL.txt'), 'utf8')).toBe('licence Alpha')
  })

  it('removes files left by an earlier run', () => {
    const target = mkdtempSync(join(tmpdir(), 'omk-fonts-old-'))
    writeFileSync(join(target, 'old.woff2'), 'old')
    copyFonts(manifest, fakeSources(), target)
    expect(existsSync(join(target, 'old.woff2'))).toBe(false)
  })

  it('reports files that are not in the package instead of throwing', () => {
    const target = join(mkdtempSync(join(tmpdir(), 'omk-fonts-out-')), 'fonts')
    const result = copyFonts(manifest, mkdtempSync(join(tmpdir(), 'omk-fonts-empty-')), target)
    expect(result.copied).toEqual([])
    expect(result.missing).toHaveLength(MISSING_FILES)
  })

  it('names the licence after the package', () => {
    expect(licenseName('@fontsource/archivo-narrow')).toBe('archivo-narrow-OFL.txt')
  })

  it('writes its command line messages in English', () => {
    const script = join(process.cwd(), 'tools/fonts.mjs')
    const empty = spawnSync('node', [script], { cwd: mkdtempSync(join(tmpdir(), 'omk-fonts-cli-')), encoding: 'utf8' })
    expect(empty.status).toBe(1)
    expect(empty.stderr).toMatch(/^Missing fonts: node_modules\//)
    const realManifest = JSON.parse(readFileSync(join(process.cwd(), 'src/page/theme/fonts.json'), 'utf8')) as Manifest
    const project = mkdtempSync(join(tmpdir(), 'omk-fonts-cli-ok-'))
    writeSources(realManifest, join(project, 'node_modules'))
    const ok = spawnSync('node', [script], { cwd: project, encoding: 'utf8' })
    expect(ok.status).toBe(0)
    expect(ok.stdout).toMatch(/^\d+ files copied to \.public\/fonts\n$/)
  })
})
