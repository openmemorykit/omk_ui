import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../src/shared/config/config-schema'
import { readSource } from '../page/theme/read-source'

type LuaValue = string | number | boolean | null | readonly LuaValue[]
interface LuaTable { readonly [key: string]: LuaTable | LuaValue }

const SHARED_CONFIG_LINE = /^(\w+)\s*=\s*(.*?),?$/
const SECTION_START = /^(\w+)\s*=\s*\{$/
const SECTION_END = /^\},?$/
const QUOTED = /^'(.*)'$/
const EXPORTER = "exports('getConfig', function() return Config end)"

const LUA_VALUES: ReadonlyMap<string, LuaValue> = new Map<string, LuaValue>([['nil', null], ['true', true], ['false', false], ['{}', []]])
const ROOT_SECTION = 'Config'

function parseValue(text: string): LuaValue {
  if (LUA_VALUES.has(text)) return LUA_VALUES.get(text) ?? null
  const quoted = QUOTED.exec(text)
  return quoted === null ? Number(text) : (quoted[1] ?? '')
}

function parseConfig(source: string): LuaTable {
  const config: Record<string, Record<string, LuaValue>> = {}
  let section: Record<string, LuaValue> | null = null
  for (const rawLine of source.split('\n')) {
    const line = rawLine.replace(/\s+--.*$/, '').trim()
    const start = SECTION_START.exec(line)
    if (start !== null && start[1] !== ROOT_SECTION) {
      section = {}
      config[start[1] ?? ''] = section
    } else if (SECTION_END.test(line)) section = null
    else if (section !== null) {
      const entry = SHARED_CONFIG_LINE.exec(line)
      const [, key = '', value = ''] = entry ?? []
      if (entry !== null) section[key] = parseValue(value)
    }
  }
  return config
}

describe('config.lua', () => {
  it('declares the global Config table that both exporters return', () => {
    expect(readSource('omk_ui/config.lua')).toMatch(/^Config\s*=\s*\{$/m)
  })

  it('repeats every key of KitConfig with its default value', () => {
    expect(parseConfig(readSource('omk_ui/config.lua'))).toEqual(JSON.parse(JSON.stringify(DEFAULT_CONFIG)))
  })
})

describe.each(['client', 'server'])('%s/config_export.lua', (side) => {
  it('exports Config through getConfig', () => {
    expect(readFileSync(`omk_ui/${side}/config_export.lua`, 'utf8').trim()).toBe(EXPORTER)
  })
})

describe('git and CI files', () => {
  it('ignores the built scripts, which the archive delivers', () => {
    expect(readSource('.gitignore').split('\n')).toContain('omk_ui/dist/')
  })

  it('checks the Lua syntax, then runs busted on the shared fixtures, in a job of its own', () => {
    const workflow = readSource('.github/workflows/check.yml')
    const luaJob = workflow.slice(workflow.indexOf('\n  lua:'))
    expect(luaJob).toContain('node:22-alpine')
    expect(luaJob).toContain('luac5.4 -p omk_ui/config.lua omk_ui/client/config_export.lua omk_ui/server/config_export.lua omk_ui/lib/client.lua')
    expect(luaJob).toContain("node:22 sh -c 'npx -y npm@11.21.3 ci'")
    expect(luaJob.indexOf('npm@11.21.3 ci')).toBeLessThan(luaJob.indexOf('tools/test-lua.sh'))
  })
})
