import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { FIRST_ARGUMENT_INDEX, isMainModule } from './main-module.mjs'
import { collectDeliveredEntries, FOLDER } from './release.mjs'

const USAGE = 'usage: node tools/export-build.mjs <destination>'
const PARENT = '..'
const STAGING_PREFIX = `.${FOLDER}-export-`
const PREVIOUS_SUFFIX = '.previous'

const SAME_PATH = ''

function isInside(parent, child) {
  const path = relative(parent, child)
  return path === SAME_PATH || (path !== PARENT && !path.startsWith(`${PARENT}${sep}`) && !isAbsolute(path))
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
  const destinationContainsProject = isInside(realTarget, realPathOf(root))
  const destinationIsInsideDeliveredFolder = isInside(realPathOf(join(root, FOLDER)), realTarget)
  if (destinationContainsProject) throw new Error(`destination ${target}: it contains the delivered project`)
  if (destinationIsInsideDeliveredFolder) throw new Error(`destination ${target}: it is inside the delivered folder`)
  for (const linked of [target, join(target, FOLDER)]) {
    if (isSymbolicLink(linked)) throw new Error(`destination ${target}: ${linked} is a symbolic link, refused`)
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

function leftoversOf(target) {
  return readdirSync(target).filter((name) => name.startsWith(STAGING_PREFIX)).sort().map((name) => join(target, name))
}

function recoverInterruptedExport(target) {
  const exported = join(target, FOLDER)
  const leftovers = leftoversOf(target)
  const previous = leftovers.filter((path) => path.endsWith(PREVIOUS_SUFFIX))
  const mustPutBack = !existsSync(exported) && previous.length > 0
  if (mustPutBack && previous.length > 1) throw new Error(`${target}: ${previous.length} previous exports left aside (${previous.map((path) => basename(path)).join(', ')}): keep the right one as ${FOLDER} and delete the others`)
  if (mustPutBack) renameSync(previous[0], exported)
  leftoversOf(target).forEach((path) => rmSync(path, { recursive: true, force: true }))
}

export function exportBuild(root, destination) {
  checkDestination(root, destination)
  const entries = collectDeliveredEntries(root)
  const target = resolve(destination)
  mkdirSync(target, { recursive: true })
  recoverInterruptedExport(target)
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
  const destination = process.argv[FIRST_ARGUMENT_INDEX]
  if (destination === undefined || process.argv.length > FIRST_ARGUMENT_INDEX + 1) {
    console.error(`destination missing. ${USAGE}`)
    process.exit(1)
  }
  try {
    const files = exportBuild('.', destination)
    console.log(`${files.length} files exported to ${join(resolve(destination), FOLDER)}`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

if (isMainModule(import.meta.url)) main()
