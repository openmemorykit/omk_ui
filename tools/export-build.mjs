import { existsSync, lstatSync, mkdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { isMainModule } from './main-module.mjs'
import { collectDeliveredEntries, FOLDER } from './release.mjs'

const USAGE = 'usage : node tools/export-build.mjs <destination>'
const PARENT = '..'
const STAGING_PREFIX = `.${FOLDER}-export-`
const PREVIOUS_SUFFIX = '.previous'

function isInside(parent, child) {
  const path = relative(parent, child)
  return path === '' || (path !== PARENT && !path.startsWith(`${PARENT}${sep}`) && !isAbsolute(path))
}

function realPathOf(path) {
  const missing = []
  let existing = resolve(path)
  while (!existsSync(existing)) {
    missing.unshift(basename(existing))
    existing = dirname(existing)
  }
  return join(realpathSync(existing), ...missing)
}

function isSymbolicLink(path) {
  return lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true
}

function checkDestination(root, destination) {
  const target = resolve(destination)
  const realTarget = realPathOf(destination)
  if (isInside(realTarget, realPathOf(root)) || isInside(realPathOf(join(root, FOLDER)), realTarget)) {
    throw new Error(`destination ${target} : elle ne peut pas contenir ni se trouver dans le projet livré`)
  }
  for (const linked of [target, join(target, FOLDER)]) {
    if (isSymbolicLink(linked)) throw new Error(`destination ${target} : ${linked} est un lien symbolique, refusé`)
  }
}

function writeEntries(folder, entries) {
  for (const entry of entries) {
    const path = join(folder, entry.path)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, entry.data)
  }
}

function replaceFolder(exported, staging) {
  const previous = `${staging}${PREVIOUS_SUFFIX}`
  const hadPrevious = existsSync(exported)
  if (hadPrevious) renameSync(exported, previous)
  try {
    renameSync(staging, exported)
  } catch (failure) {
    if (hadPrevious) renameSync(previous, exported)
    throw failure
  }
  rmSync(previous, { recursive: true, force: true })
}

// Copies the delivered folder (the one the release archive holds) to <destination>/omk_ui.
// Nothing is written when the build is incomplete or the destination overlaps the source; the copy is
// written next to its final place and renamed, so a failure leaves the previous export whole.
export function exportBuild(root, destination) {
  checkDestination(root, destination)
  const entries = collectDeliveredEntries(root)
  const target = resolve(destination)
  mkdirSync(target, { recursive: true })
  const staging = join(target, `${STAGING_PREFIX}${process.pid}`)
  rmSync(staging, { recursive: true, force: true })
  try {
    writeEntries(staging, entries)
    replaceFolder(join(target, FOLDER), staging)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
  return entries.map((entry) => entry.path)
}

function main() {
  const destination = process.argv[2]
  if (destination === undefined || process.argv.length > 3) {
    console.error(`destination absente. ${USAGE}`)
    process.exit(1)
  }
  try {
    const files = exportBuild('.', destination)
    console.log(`${files.length} fichiers exportés dans ${join(resolve(destination), FOLDER)}`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

if (isMainModule(import.meta.url)) main()
