import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isMainModule } from './main-module.mjs'
import { manifestFileEntries } from './manifest-files.mjs'
import { collectFiles } from './sizes.mjs'
import { createZip } from './zip.mjs'

export const FOLDER = 'omk_ui'
const OUTPUT = 'release'
const REQUIRED = [
  'fxmanifest.lua',
  'config.lua',
  'client/config_export.lua',
  'server/config_export.lua',
  'dist/client.js',
  'dist/server.js',
  'web/index.html',
  'lib/client.lua',
]
const DELIVERED = [
  /^fxmanifest\.lua$/,
  /^config\.lua$/,
  /^(client|server)\/config_export\.lua$/,
  /^dist\/(client|server)\.js$/,
  /^web\/(index\.html|(assets|fonts)\/[^/]+)$/,
  /^locales\/[^/]+\.json$/,
  /^locales\/overrides\/([^/]+\.json|\.gitkeep)$/,
  /^branding\/[^/]+$/,
  /^lib\/client\.lua$/,
]
const ROOT_FILES = ['LICENSE', 'THIRD_PARTY.md']
const MANIFEST = 'fxmanifest.lua'
const REGEXP_CHARACTERS = /[.+?^${}()|[\]\\]/g
const WILDCARDS = /\*\*|\*/g
const WILDCARD_PATTERN = { '**': '.*', '*': '[^/]*' }
const WILDCARD_MARK = '*'

export function isDelivered(path) {
  return DELIVERED.some((pattern) => pattern.test(path))
}

function manifestPattern(entry) {
  const escaped = entry.replace(REGEXP_CHARACTERS, '\\$&')
  return new RegExp(`^${escaped.replace(WILDCARDS, (wildcard) => WILDCARD_PATTERN[wildcard])}$`)
}

function missingFromArchive(entry, onDisk) {
  if (!entry.includes(WILDCARD_MARK)) return onDisk.some((file) => file.path === entry && isDelivered(entry)) ? [] : [entry]
  const pattern = manifestPattern(entry)
  return onDisk.filter((file) => pattern.test(file.path) && !isDelivered(file.path)).map((file) => file.path)
}

function checkManifestFiles(manifest, onDisk) {
  const missing = manifestFileEntries(manifest).flatMap((entry) => missingFromArchive(entry, onDisk).map((path) => ({ path, entry })))
  const [first] = missing
  if (first !== undefined) throw new Error(`${FOLDER}/${first.path} : nommé par le manifeste (${first.entry}), absent de l'archive : lance npm run build ou ajoute-le à DELIVERED`)
}

export function archiveName(version) {
  return `${FOLDER}-${version}.zip`
}

// The files of the delivered folder, relative to it, with the licence files at its root.
export function collectDeliveredEntries(root) {
  const onDisk = collectFiles(join(root, FOLDER))
  const delivered = onDisk.filter((file) => isDelivered(file.path))
  for (const required of REQUIRED) {
    if (!delivered.some((file) => file.path === required)) throw new Error(`${FOLDER}/${required} absent : lance npm run build`)
  }
  checkManifestFiles(delivered.find((file) => file.path === MANIFEST).data.toString('utf8'), onDisk)
  const copied = ROOT_FILES.map((name) => ({ path: name, data: readFileSync(join(root, name)) }))
  return [...delivered, ...copied].sort((left, right) => (left.path < right.path ? -1 : 1))
}

export function buildArchive(root) {
  return createZip(collectDeliveredEntries(root).map((file) => ({ name: `${FOLDER}/${file.path}`, data: file.data })))
}

function main() {
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version
  try {
    const archive = buildArchive('.')
    mkdirSync(OUTPUT, { recursive: true })
    writeFileSync(join(OUTPUT, archiveName(version)), archive)
    console.log(`${OUTPUT}/${archiveName(version)} : ${archive.length} octets`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

if (isMainModule(import.meta.url)) main()
