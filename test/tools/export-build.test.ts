import { existsSync, rmSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { exportBuild } from '../../tools/export-build.mjs'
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
  'branding/logo.png',
  'lib/client.lua',
  'LICENSE',
  'THIRD_PARTY.md',
]
const stray = ['node_modules/vue/index.js', 'src/main.ts', 'web/main.ts', 'dist/client.js.map', 'notes.txt']
const PRIVATE_BUILD_REPOSITORY_NAME = /omk-[a-z-]+-build/

function project(missing = ''): string {
  const root = mkdtempSync(join(tmpdir(), 'omk-export-source-'))
  for (const path of delivered.filter((entry) => entry !== missing && !['LICENSE', 'THIRD_PARTY.md'].includes(entry))) {
    mkdirSync(dirname(join(root, 'omk_ui', path)), { recursive: true })
    writeFileSync(join(root, 'omk_ui', path), `content of ${path}`)
  }
  writeFileSync(join(root, 'LICENSE'), 'MIT licence')
  writeFileSync(join(root, 'THIRD_PARTY.md'), 'third party')
  return root
}

function listing(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()
}

function destination(): string {
  return mkdtempSync(join(tmpdir(), 'omk-export-destination-'))
}

describe('tools/export-build', () => {
  it('copies the delivered folder into <destination>/omk_ui with the licence files', () => {
    const target = destination()
    exportBuild(project(), target)
    expect(listing(join(target, 'omk_ui'))).toEqual([...delivered].sort())
  })

  it('keeps the content of every file', () => {
    const target = destination()
    exportBuild(project(), target)
    expect(readFileSync(join(target, 'omk_ui', 'web/assets/a.js'), 'utf8')).toBe('content of web/assets/a.js')
    expect(readFileSync(join(target, 'omk_ui', 'LICENSE'), 'utf8')).toBe('MIT licence')
  })

  it.each(stray)('leaves %s out of the export', (path) => {
    const root = project()
    mkdirSync(dirname(join(root, 'omk_ui', path)), { recursive: true })
    writeFileSync(join(root, 'omk_ui', path), 'x')
    const target = destination()
    exportBuild(root, target)
    expect(listing(join(target, 'omk_ui'))).not.toContain(path)
  })

  it('writes nothing outside omk_ui in the destination', () => {
    const target = destination()
    writeFileSync(join(target, 'README.md'), 'kept')
    exportBuild(project(), target)
    expect(readdirSync(target).sort()).toEqual(['README.md', 'omk_ui'])
    expect(readFileSync(join(target, 'README.md'), 'utf8')).toBe('kept')
  })

  it('removes the files of a previous export that are no longer delivered', () => {
    const target = destination()
    mkdirSync(join(target, 'omk_ui', 'web'), { recursive: true })
    writeFileSync(join(target, 'omk_ui', 'web', 'old.js'), 'old')
    exportBuild(project(), target)
    expect(listing(join(target, 'omk_ui'))).not.toContain('web/old.js')
  })

  it('deletes what an interrupted export left next to the folder, once the next export is done', () => {
    const target = destination()
    mkdirSync(join(target, 'omk_ui'))
    mkdirSync(join(target, '.omk_ui-export-4242'))
    writeFileSync(join(target, '.omk_ui-export-4242', 'half.js'), 'half')
    mkdirSync(join(target, '.omk_ui-export-4243.previous'))
    writeFileSync(join(target, '.omk_ui-export-4243.previous', 'old.js'), 'old')
    exportBuild(project(), target)
    expect(readdirSync(target)).toEqual(['omk_ui'])
  })

  it('refuses to pick between two previous exports left aside with no export in place, and deletes neither', () => {
    const target = destination()
    for (const pid of ['9', '10']) {
      mkdirSync(join(target, `.omk_ui-export-${pid}.previous`))
      writeFileSync(join(target, `.omk_ui-export-${pid}.previous`, 'old.js'), pid)
    }
    expect(() => exportBuild(project(), target)).toThrow('2 previous exports left aside')
    expect(readdirSync(target).sort()).toEqual(['.omk_ui-export-10.previous', '.omk_ui-export-9.previous'])
  })

  it('keeps what is next to the folder when it is not a leftover of an export', () => {
    const target = destination()
    mkdirSync(join(target, '.omk_ui-export'))
    writeFileSync(join(target, 'notes.txt'), 'kept')
    exportBuild(project(), target)
    expect(readdirSync(target).sort()).toEqual(['.omk_ui-export', 'notes.txt', 'omk_ui'])
  })

  it('creates the destination when it does not exist', () => {
    const target = join(destination(), 'nested', 'build')
    exportBuild(project(), target)
    expect(listing(join(target, 'omk_ui'))).toContain('web/index.html')
  })

  it.each(['web/index.html', 'dist/client.js', 'dist/server.js', 'fxmanifest.lua', 'lib/client.lua'])('refuses a delivered folder without %s and writes nothing', (path) => {
    const target = destination()
    expect(() => exportBuild(project(path), target)).toThrow(path)
    expect(readdirSync(target)).toEqual([])
  })

  it('refuses a destination inside the delivered folder, and says it is inside', () => {
    const root = project()
    expect(() => exportBuild(root, join(root, 'omk_ui', 'web'))).toThrow('it is inside the delivered folder')
  })

  it('refuses a destination that contains the project, the project itself included, and says it contains it', () => {
    const root = project()
    expect(() => exportBuild(root, root)).toThrow('it contains the delivered project')
    expect(() => exportBuild(root, dirname(root))).toThrow('it contains the delivered project')
  })

  it('exports from the command line to the destination argument', () => {
    const target = destination()
    const run = spawnSync('node', [join(process.cwd(), 'tools/export-build.mjs'), target], { cwd: project(), encoding: 'utf8' })
    expect(run.status).toBe(0)
    expect(listing(join(target, 'omk_ui'))).toContain('web/index.html')
    expect(run.stdout).toContain('files exported to')
  })

  it('fails from the command line without a destination', () => {
    const run = spawnSync('node', [join(process.cwd(), 'tools/export-build.mjs')], { cwd: project(), encoding: 'utf8' })
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('destination missing. usage: node tools/export-build.mjs <destination>')
  })

  it('fails from the command line when the page is missing', () => {
    const run = spawnSync('node', [join(process.cwd(), 'tools/export-build.mjs'), destination()], { cwd: project('web/index.html'), encoding: 'utf8' })
    expect(run.status).toBe(1)
  })

  it('has no default path and names no private repository', () => {
    const source = readSource('tools/export-build.mjs')
    expect(source).not.toContain('/home/')
    expect(source).not.toMatch(PRIVATE_BUILD_REPOSITORY_NAME)
  })
})

describe('tools/export-build: links and interrupted writes', () => {
  function linkTo(path: string): string {
    const link = join(mkdtempSync(join(tmpdir(), 'omk-export-link-')), 'link')
    symlinkSync(path, link)
    return link
  }

  it('refuses a destination that is a link to the project and leaves the project as it was', () => {
    const root = project()
    const before = listing(join(root, 'omk_ui'))
    expect(() => exportBuild(root, linkTo(root))).toThrow('destination')
    expect(listing(join(root, 'omk_ui'))).toEqual(before)
  })

  it('refuses a destination that is a link to the delivered folder, or to a folder below it', () => {
    const root = project()
    expect(() => exportBuild(root, linkTo(join(root, 'omk_ui')))).toThrow('destination')
    expect(() => exportBuild(root, join(linkTo(join(root, 'omk_ui')), 'web'))).toThrow('destination')
  })

  it('refuses a destination that is a link, even to a harmless folder', () => {
    expect(() => exportBuild(project(), linkTo(destination()))).toThrow('is a symbolic link, refused')
  })

  it('refuses a destination whose omk_ui is a link, and does not write through it', () => {
    const root = project()
    const target = destination()
    const elsewhere = destination()
    symlinkSync(elsewhere, join(target, 'omk_ui'))
    expect(() => exportBuild(root, target)).toThrow('is a symbolic link, refused')
    expect(readdirSync(elsewhere)).toEqual([])
  })

  it('refuses a destination named like ..x inside the delivered folder', () => {
    const root = project()
    expect(() => exportBuild(root, join(root, 'omk_ui', '..x'))).toThrow('destination')
    expect(existsSync(join(root, 'omk_ui', '..x'))).toBe(false)
  })

  it('accepts a destination whose name starts with two dots when it is outside the project', () => {
    const target = join(destination(), '..kept')
    exportBuild(project(), target)
    expect(listing(join(target, 'omk_ui'))).toContain('web/index.html')
  })

  it.each(['LICENSE', 'THIRD_PARTY.md'])('writes nothing when %s is missing at the root of the project', (name) => {
    const root = project()
    rmSync(join(root, name))
    const target = destination()
    expect(() => exportBuild(root, target)).toThrow(name)
    expect(readdirSync(target)).toEqual([])
  })

  it('refuses a delivered folder whose manifest names a file the export would not carry, and writes nothing', () => {
    const root = project()
    writeFileSync(join(root, 'omk_ui', 'fxmanifest.lua'), "client_scripts { 'lib/extra.lua' }\n")
    const target = destination()
    expect(() => exportBuild(root, target)).toThrow('lib/extra.lua')
    expect(readdirSync(target)).toEqual([])
  })

  function scriptThroughLink(name: string): string {
    return linkTo(join(process.cwd(), 'tools', name))
  }

  it('runs export-build from the command line when the script is reached through a link', () => {
    const target = destination()
    const run = spawnSync('node', [scriptThroughLink('export-build.mjs'), target], { cwd: project(), encoding: 'utf8' })
    expect(run.status).toBe(0)
    expect(listing(join(target, 'omk_ui'))).toContain('web/index.html')
  })

  it('runs release from the command line when the script is reached through a link', () => {
    const root = project()
    writeFileSync(join(root, 'package.json'), '{"version":"0.1.0"}')
    const run = spawnSync('node', [scriptThroughLink('release.mjs')], { cwd: root, encoding: 'utf8' })
    expect(run.status).toBe(0)
    expect(existsSync(join(root, 'release', 'omk_ui-0.1.0.zip'))).toBe(true)
  })
})

describe('export-build script', () => {
  it('is an npm script that takes the destination as argument', () => {
    const scripts = (JSON.parse(readSource('package.json')) as { scripts: Record<string, string> }).scripts
    expect(scripts['export-build']).toBe('node tools/export-build.mjs')
  })
})
