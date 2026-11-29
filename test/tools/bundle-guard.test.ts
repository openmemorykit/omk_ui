import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bundleProblems, REAL_BUNDLE_MIN_CHARS } from '../../tools/bundle-guard.mjs'

const REAL_CODE = `/*${'x'.repeat(REAL_BUNDLE_MIN_CHARS)}*/`
const wrapped = (body: string): string => `"use strict";(()=>{${body}${REAL_CODE}})();`

describe('tools/bundle-guard: one script of dist', () => {
  it('finds nothing wrong with a wrapped script that holds real code', () => {
    expect(bundleProblems(wrapped('console.log(1);'), 'client')).toEqual([])
    expect(bundleProblems(wrapped('console.log(1);'), 'server')).toEqual([])
  })

  it('refuses a script that is not wrapped in a function', () => {
    expect(bundleProblems(`var leaked=1;${REAL_CODE}`, 'client')).toContain('not wrapped in a function')
  })

  it.each(['client', 'server'])('refuses module syntax in the %s script', (side) => {
    expect(bundleProblems(`${wrapped('')}\nimport{a}from"b";`, side)).toContain('module syntax')
    expect(bundleProblems(`${wrapped('')}\nexport{a};`, side)).toContain('module syntax')
  })

  it.each(['client', 'server'])('refuses a @citizenfx package in the %s script', (side) => {
    expect(bundleProblems(wrapped('"@citizenfx/client";'), side)).toContain('@citizenfx package')
  })

  it('refuses require() and the commonjs wrapper in the client only', () => {
    expect(bundleProblems(wrapped('require("x");'), 'client')).toContain('require()')
    expect(bundleProblems(wrapped('var a=__commonJS({});'), 'client')).toContain('commonjs wrapper')
    expect(bundleProblems(wrapped('require("x");__commonJS({});'), 'server')).toEqual([])
  })

  it('refuses module.exports in the server only', () => {
    expect(bundleProblems(wrapped('module.exports=1;'), 'server')).toContain('module.exports')
    expect(bundleProblems(wrapped('module.exports=1;'), 'client')).toEqual([])
  })

  it.each(['client', 'server'])('refuses TextEncoder and TextDecoder in the %s script, absent from the JS runtime of the game client', (side) => {
    expect(bundleProblems(wrapped('new TextEncoder().encode(a);'), side)).toContain('TextEncoder or TextDecoder')
    expect(bundleProblems(wrapped('new TextDecoder().decode(a);'), side)).toContain('TextEncoder or TextDecoder')
    expect(bundleProblems(wrapped('var textLength=1;'), side)).toEqual([])
  })

  it('refuses a script too small to hold the code it imports', () => {
    expect(bundleProblems('"use strict";(()=>{})();', 'client')).toContain('too small to hold its imports')
  })
})

function distOf(client: string, server: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'omk-dist-'))
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'client.js'), client)
  writeFileSync(join(folder, 'server.js'), server)
  return folder
}

function runGuard(folder: string): { status: number | null; stderr: string } {
  const { status, stderr } = spawnSync('node', [join(process.cwd(), 'tools/bundle-guard.mjs'), folder], { encoding: 'utf8' })
  return { status, stderr }
}

describe('tools/bundle-guard: the dist folder', () => {
  it('exits 0 on a good dist', () => {
    expect(runGuard(distOf(wrapped('1;'), wrapped('2;'))).status).toBe(0)
  })

  it('exits 1 and names the script and the problem on a bad dist', () => {
    const run = runGuard(distOf(wrapped('require("x");'), wrapped('1;')))
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('client.js')
    expect(run.stderr).toContain('require()')
  })

  it('exits 1 when a script is missing', () => {
    const folder = mkdtempSync(join(tmpdir(), 'omk-dist-'))
    writeFileSync(join(folder, 'client.js'), wrapped('1;'))
    const run = runGuard(folder)
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('server.js')
  })
})
