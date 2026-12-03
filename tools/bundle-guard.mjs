import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { firstArgument, isMainModule } from './main-module.mjs'

export const REAL_BUNDLE_MIN_CHARS = 20_000

const FUNCTION_WRAPPER = /^("use strict";)?\(\(\)=>\{[\s\S]*\}\)\(\);?\s*$/
const MODULE_SYNTAX = /(^|[;}\n])(import|export)[\s{*"']/
const REQUIRE_CALL = /\brequire\(/
const TEXT_CODEC = /\bText(En|De)coder\b/
const FILE_BY_SIDE = { client: 'client.js', server: 'server.js' }

const EVERY_SCRIPT = [
  { problem: 'not wrapped in a function', found: (code) => !FUNCTION_WRAPPER.test(code) },
  { problem: 'module syntax', found: (code) => MODULE_SYNTAX.test(code) },
  { problem: '@citizenfx package', found: (code) => code.includes('@citizenfx') },
  { problem: 'TextEncoder or TextDecoder', found: (code) => TEXT_CODEC.test(code) },
  { problem: 'too small to hold its imports', found: (code) => code.length < REAL_BUNDLE_MIN_CHARS },
]
const RULES_BY_SIDE = {
  client: [
    { problem: 'require()', found: (code) => REQUIRE_CALL.test(code) },
    { problem: 'commonjs wrapper', found: (code) => code.includes('__commonJS') },
  ],
  server: [{ problem: 'module.exports', found: (code) => code.includes('module.exports') }],
}

export function bundleProblems(code, side) {
  return [...EVERY_SCRIPT, ...(RULES_BY_SIDE[side] ?? [])].filter((rule) => rule.found(code)).map((rule) => rule.problem)
}

function folderProblems(folder) {
  return Object.entries(FILE_BY_SIDE).flatMap(([side, file]) => {
    const path = join(folder, file)
    if (!existsSync(path)) return [`${file} : absent`]
    return bundleProblems(readFileSync(path, 'utf8'), side).map((problem) => `${file} : ${problem}`)
  })
}

function main(folder) {
  const problems = folderProblems(folder)
  if (problems.length === 0) return
  console.error(problems.join('\n'))
  process.exit(1)
}

if (isMainModule(import.meta.url)) main(firstArgument())
