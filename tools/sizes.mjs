import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { firstArgument, isMainModule } from './main-module.mjs'

const KILO = 1000
const GZIP_LEVEL = 9
const JS_KILOBYTES = 170
const JS_GZIP_KILOBYTES = 60
const CSS_KILOBYTES = 30
const FONT_KILOBYTES = 150
const FONT_FAMILIES = 2
const CLIENT_SCRIPT_KILOBYTES = 141
const SERVER_SCRIPT_KILOBYTES = 76
export const BUDGETS = {
  jsBytes: JS_KILOBYTES * KILO,
  jsGzipBytes: JS_GZIP_KILOBYTES * KILO,
  cssBytes: CSS_KILOBYTES * KILO,
  fontBytes: FONT_KILOBYTES * KILO,
  fontFamilies: FONT_FAMILIES,
  clientScriptBytes: CLIENT_SCRIPT_KILOBYTES * KILO,
  serverScriptBytes: SERVER_SCRIPT_KILOBYTES * KILO,
}
const SCRIPT_CAPS = [
  ['client.js', BUDGETS.clientScriptBytes],
  ['server.js', BUDGETS.serverScriptBytes],
]
const SCRIPTS_FOLDER = 'dist'
const PREVIEW_MARKER = 'data-omk-preview'
const VALIBOT_MARKER = '~standard'
export const REPORT_VOCABULARY_MARKER = 'configApplied'
const ASSETS = 'assets/'
const FONTS = 'fonts/'
const FONT_FAMILY_SUFFIX = /-latin-.*$/

export function collectFiles(root, prefix = '') {
  return readdirSync(join(root, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = prefix.length === 0 ? entry.name : `${prefix}/${entry.name}`
    return entry.isDirectory() ? collectFiles(root, path) : [{ path, data: readFileSync(join(root, path)) }]
  })
}

const total = (files) => files.reduce((sum, file) => sum + file.data.length, 0)
const inFolder = (files, folder, extension) => files.filter((file) => file.path.startsWith(folder) && file.path.endsWith(extension))
const kilo = (bytes) => `${(bytes / KILO).toFixed(1)} kB`

function measure(files) {
  const scripts = inFolder(files, ASSETS, '.js')
  const fonts = files.filter((file) => file.path.startsWith(FONTS))
  const families = new Set(fonts.filter((file) => file.path.endsWith('.woff2')).map((file) => file.path.slice(FONTS.length).replace(FONT_FAMILY_SUFFIX, '')))
  return {
    js: total(scripts),
    jsGzip: scripts.length === 0 ? 0 : gzipSync(Buffer.concat(scripts.map((file) => file.data)), { level: GZIP_LEVEL }).length,
    css: total(inFolder(files, ASSETS, '.css')),
    fonts: total(fonts),
    families: families.size,
  }
}

export function checkScriptSizes(files) {
  const rows = SCRIPT_CAPS.map(([name, cap]) => ({ label: `${SCRIPTS_FOLDER}/${name}`, size: files.find((file) => file.path === name)?.data.length, cap }))
  const report = rows.filter((row) => row.size !== undefined).map((row) => `${row.label}: ${kilo(row.size)} / ${kilo(row.cap)}`)
  const errors = rows.flatMap((row) => {
    if (row.size === undefined) return [`${row.label}: missing from the delivered folder`]
    return row.size > row.cap ? [`${row.label}: ${kilo(row.size)} / ${kilo(row.cap)}, over budget`] : []
  })
  return { report, errors }
}

function leaks(files) {
  const preview = files.filter((file) => file.data.includes(PREVIEW_MARKER)).map((file) => `${file.path} contains ${PREVIEW_MARKER}`)
  const valibot = files.filter((file) => file.path.startsWith(ASSETS) && file.data.includes(VALIBOT_MARKER)).map((file) => `${file.path} contains ${VALIBOT_MARKER} (valibot in the delivered build)`)
  const vocabulary = files.filter((file) => file.path.startsWith(ASSETS) && file.data.includes(REPORT_VOCABULARY_MARKER)).map((file) => `${file.path} contains ${REPORT_VOCABULARY_MARKER} (the whole report vocabulary is in the delivered page)`)
  return [...preview, ...valibot, ...vocabulary]
}

export function checkSizes(files) {
  const size = measure(files)
  const rows = [
    ['JS minified', size.js, BUDGETS.jsBytes],
    ['JS gzip', size.jsGzip, BUDGETS.jsGzipBytes],
    ['CSS minified', size.css, BUDGETS.cssBytes],
    ['fonts (licences included)', size.fonts, BUDGETS.fontBytes],
    ['font families', size.families, BUDGETS.fontFamilies],
  ]
  const format = (value, limit) => (limit > KILO ? `${kilo(value)} / ${kilo(limit)}` : `${value} / ${limit}`)
  const report = rows.map(([name, value, limit]) => `${name}: ${format(value, limit)}`)
  const errors = rows.filter(([, value, limit]) => value > limit).map(([name, value, limit]) => `${name}: ${format(value, limit)}, over budget`)
  return { report, errors: [...errors, ...leaks(files)] }
}

function readFolder(dir) {
  try {
    return collectFiles(dir)
  } catch {
    return null
  }
}

function main(dir) {
  const files = readFolder(dir)
  if (files === null) {
    console.error(`Unreadable folder: ${dir}`)
    process.exit(1)
  }
  const scripts = checkScriptSizes(readFolder(join(dirname(resolve(dir)), SCRIPTS_FOLDER)) ?? [])
  const page = checkSizes(files)
  const report = [...page.report, ...scripts.report]
  const errors = [...page.errors, ...scripts.errors]
  console.log(report.join('\n'))
  if (errors.length > 0) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
}

if (isMainModule(import.meta.url)) main(firstArgument())
