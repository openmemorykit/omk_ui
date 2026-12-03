import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { archiveName, buildArchive, isDelivered } from '../../tools/release.mjs'
import { manifestFileEntries } from '../../tools/manifest-files.mjs'
import { readSource } from '../page/theme/read-source'

const delivered = [
  'fxmanifest.lua',
  'config.lua',
  'client/config_export.lua',
  'server/config_export.lua',
  'dist/client.js',
  'dist/server.js',
  'web/index.html',
  'web/assets/a.js',
  'web/fonts/a.woff2',
  'locales/fr.json',
  'locales/overrides/.gitkeep',
  'locales/overrides/server.json',
  'branding/.gitkeep',
  'branding/logo.png',
  'lib/client.lua',
]
const stray = ['notes.txt', 'web/.DS_Store', 'dist/client.js.map', 'client/main.lua', 'locales/draft.txt', 'locales/overrides/draft.txt', 'src/main.ts', 'lib/server.lua']

const MANIFEST_PATH = 'fxmanifest.lua'
const VERSION_LINE = "version '0.1.0'\n"

function project(missing = '', manifest = VERSION_LINE, onDisk: readonly string[] = []): string {
  const root = mkdtempSync(join(tmpdir(), 'omk-release-'))
  for (const path of [...delivered.filter((entry) => entry !== missing), ...onDisk]) {
    mkdirSync(dirname(join(root, 'omk_ui', path)), { recursive: true })
    writeFileSync(join(root, 'omk_ui', path), path === MANIFEST_PATH ? manifest : 'x')
  }
  writeFileSync(join(root, 'LICENSE'), 'MIT licence')
  writeFileSync(join(root, 'THIRD_PARTY.md'), 'tiers')
  writeFileSync(join(root, 'package.json'), '{"version":"0.1.0"}')
  return root
}

function names(zip: Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), 'omk-release-list-'))
  writeFileSync(join(dir, 'a.zip'), zip)
  return spawnSync('unzip', ['-l', join(dir, 'a.zip')], { encoding: 'utf8' }).stdout
}

describe('tools/release', () => {
  it('names the archive after the version', () => {
    expect(archiveName('0.1.0')).toBe('omk_ui-0.1.0.zip')
  })

  it('lists the delivered folder with the licence and third-party notices at its root', () => {
    const listing = names(buildArchive(project()))
    for (const name of [...delivered.map((path) => `omk_ui/${path}`), 'omk_ui/LICENSE', 'omk_ui/THIRD_PARTY.md']) {
      expect(listing).toContain(name)
    }
  })

  it('needs unzip to read the archive back', () => {
    expect(spawnSync('unzip', ['-v']).error).toBeUndefined()
  })

  it.each(stray)('leaves %s out of the archive', (path) => {
    const root = project()
    mkdirSync(dirname(join(root, 'omk_ui', path)), { recursive: true })
    writeFileSync(join(root, 'omk_ui', path), 'x')
    expect(names(buildArchive(root))).not.toContain(path)
  })

  it('does not touch the working tree to add the licence files', () => {
    const root = project()
    buildArchive(root)
    expect(spawnSync('ls', [join(root, 'omk_ui')], { encoding: 'utf8' }).stdout).not.toContain('LICENSE')
  })

  it.each(['web/index.html', 'dist/client.js', 'dist/server.js', 'config.lua', 'client/config_export.lua', 'server/config_export.lua', 'fxmanifest.lua', 'lib/client.lua'])('refuses a delivered folder without %s', (path) => {
    expect(() => buildArchive(project(path))).toThrow(`omk_ui/${path} missing: run npm run build`)
  })

  it('writes release/omk_ui-<version>.zip from the command line', () => {
    const root = project()
    const run = spawnSync('node', [join(process.cwd(), 'tools/release.mjs')], { cwd: root, encoding: 'utf8' })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('release/omk_ui-0.1.0.zip: ')
    expect(run.stdout).toMatch(/ bytes\n$/)
    const archive = readFileSync(join(root, 'release', 'omk_ui-0.1.0.zip'))
    expect(names(archive)).toContain('omk_ui/web/index.html')
  })

  it('fails from the command line when the page is missing', () => {
    expect(spawnSync('node', [join(process.cwd(), 'tools/release.mjs')], { cwd: project('web/index.html') }).status).toBe(1)
  })
})

describe('tools/release: the files the manifest names', () => {
  it.each([
    ['shared_script', "shared_script 'lib/shared.lua'\n"],
    ['client_script', "client_script 'lib/extra.lua'\n"],
    ['client_scripts', "client_scripts { 'client/config_export.lua', 'lib/extra.lua' }\n"],
    ['server_script', 'server_script "lib/server.lua"\n'],
    ['server_scripts', "server_scripts {\n  'server/config_export.lua',\n  'lib/server.lua',\n}\n"],
    ['ui_page', "ui_page 'web/other.html'\n"],
    ['files', "files {\n  'web/index.html',\n  'web/extra.js',\n}\n"],
  ])('refuses an archive that lacks the file named by %s', (_directive, lines) => {
    expect(() => buildArchive(project('', `${VERSION_LINE}${lines}`))).toThrow(/lib\/|web\/(other|extra)/)
  })

  it('refuses a file the manifest names that exists on disk but that the archive would not carry', () => {
    const manifest = `${VERSION_LINE}client_scripts { 'lib/extra.lua' }\n`
    expect(() => buildArchive(project('', manifest, ['lib/extra.lua']))).toThrow('omk_ui/lib/extra.lua: named by the manifest (lib/extra.lua), missing from the archive: run npm run build or add it to DELIVERED')
  })

  it('refuses a pattern of the manifest that matches a file the archive would not carry', () => {
    const manifest = `${VERSION_LINE}files { 'extras/*' }\n`
    expect(() => buildArchive(project('', manifest, ['extras/a.txt']))).toThrow('extras/a.txt')
  })

  it('accepts a manifest whose every named file is delivered', () => {
    const manifest = `${VERSION_LINE}shared_script 'config.lua'\nclient_scripts { 'client/config_export.lua', 'dist/client.js' }\nui_page 'web/index.html'\nfiles { 'web/index.html', 'web/assets/*', 'locales/*.json' }\n`
    expect(names(buildArchive(project('', manifest)))).toContain('omk_ui/dist/client.js')
  })

  it('accepts a pattern that matches nothing, because a folder may hold only its .gitkeep', () => {
    const manifest = `${VERSION_LINE}files { 'locales/overrides/*.json', 'branding/*' }\n`
    expect(() => buildArchive(project('', manifest))).not.toThrow()
  })

  it('ignores a file of another resource and a directive that is commented out', () => {
    const manifest = `${VERSION_LINE}-- client_script 'ghost.lua'\nclient_script '@other_resource/lib.lua'\n`
    expect(() => buildArchive(project('', manifest))).not.toThrow()
  })

  it('delivers every file the real manifest names', () => {
    const entries = manifestFileEntries(readSource('omk_ui/fxmanifest.lua'))
    expect(entries.length).toBeGreaterThan(0)
    entries.forEach((entry) => expect(isDelivered(entry.replaceAll('*', 'sample')), entry).toBe(true))
  })
})
