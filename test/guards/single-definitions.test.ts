import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SOURCE_FOLDER = 'src'
const PAGE_FOLDER = 'src/page'
const MESSAGE_READING_DECLARATION = /^(export )?function (readMessage|createMessageHandler)\b/m
const MESSAGE_ORIGIN_BOUND_DECLARATION = /^export const MESSAGE_ORIGIN_MAX_LENGTH = /m
const SLICE_START_DECLARATION = /^(export )?const (SLICE_)?START = 0$/m
const SLICE_START_USE = /\bSLICE_START\b/
const REPORT_LIMIT_LITERALS = /\b(2048|8192)\b/
const STACK_CLOSE_COMMAND_DECLARATION = /^export (type|interface) StackCloseCommand\b/m
const BARE_CLOSE_COMMAND_DECLARATION = /^export (type|interface) CloseCommand\b/m
const LOCALE_NAME_PATTERN_COPY = /\[a-z\]\{2\}/
const PLACEHOLDER_PATTERN_COPY = /\\\{\(\[A-Za-z\]/
const UTF8_COUNTER = /utf8ByteLength/
const UTF8_LOOP_COPY = /charCodeAt|0xd800/i
const OWN_TRY_BLOCK = /\btry\b/
const PRINTABLE_CONTROL_CLASS_COPY = /\\p\{Cf\}/
const RESERVED_KEY_LIST_COPY = /getOwnPropertyNames\(Object\.prototype\)/
const KIT_LINK_LITERALS = /'omk_ui_reply'|'omk_ui:ready'/
const KIT_RESOURCE_LITERAL = "'omk_ui'"
const COMMAND_REPLY_DECLARATION = /^export type CommandReply\b/m
const FORGED_CALL_LINE = /kind: ReportKind\.ForgedCall\b/
const MILLISECONDS_PER_SECOND_DECLARATION = /^(export )?const MILLISECONDS_PER_SECOND = /m
const EVERY_KEY_DECLARATION = /^(export )?function everyKey\b/m

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    return entry.isDirectory() ? sourceFiles(path) : /\.(ts|vue)$/.test(entry.name) ? [path] : []
  })
}

function filesMatching(pattern: RegExp): string[] {
  return sourceFiles(SOURCE_FOLDER).filter((path) => pattern.test(readFileSync(path, 'utf8')))
}

describe('definitions that live in one place', () => {
  it('names the stack close command apart from the network one, so they never share a name', () => {
    expect(filesMatching(STACK_CLOSE_COMMAND_DECLARATION)).toStrictEqual(['src/client/domain/registry-stack.ts'])
    expect(filesMatching(BARE_CLOSE_COMMAND_DECLARATION)).toStrictEqual([])
  })

  it('names no constant for the start of a slice or for an empty length: zero is written as it is', () => {
    expect(filesMatching(SLICE_START_DECLARATION).filter((path) => path.startsWith(PAGE_FOLDER))).toStrictEqual([])
    expect(filesMatching(SLICE_START_USE).filter((path) => path.startsWith(PAGE_FOLDER))).toStrictEqual([])
  })

  it('writes the reading of the messages of the page once, in message-handler.ts and not in the host (t3 M3)', () => {
    expect(filesMatching(MESSAGE_READING_DECLARATION)).toStrictEqual(['src/page/infrastructure/host/message-handler.ts'])
  })

  it('writes the bound of a message origin once, in the file that names the vocabulary of origins (t14 Nit 1)', () => {
    expect(filesMatching(MESSAGE_ORIGIN_BOUND_DECLARATION)).toStrictEqual(['src/protocol/message-origin-vocabulary.ts'])
  })

  it('lists the reserved object keys once, in reserved-keys.ts', () => {
    expect(filesMatching(RESERVED_KEY_LIST_COPY)).toStrictEqual(['src/shared/reserved-keys.ts'])
  })

  it('takes the neutralisation of console text from core, with no copy of it in src', () => {
    expect(filesMatching(PRINTABLE_CONTROL_CLASS_COPY)).toStrictEqual([])
    expect(existsSync('src/shared/printable.ts')).toBe(false)
  })

  it('takes the operation limiter and the token bucket from core, with no copy of them in src', () => {
    expect(existsSync('src/shared/rate-limit')).toBe(false)
  })

  it('writes the 2048 and 8192 byte limits of a report once, in shared/report', () => {
    expect(filesMatching(REPORT_LIMIT_LITERALS)).toStrictEqual(['src/shared/report/report-limits.ts'])
  })

  it('writes the shape of a locale name once, so the client never sends the server a name the merge refuses', () => {
    expect(filesMatching(LOCALE_NAME_PATTERN_COPY)).toStrictEqual(['src/shared/locales/locale-name.ts'])
  })

  it('takes the reply export, the ready event and the kit name from kit-link of the contract, shared with the SDK', () => {
    expect(filesMatching(KIT_LINK_LITERALS)).toStrictEqual([])
    expect(readFileSync('src/shared/kit-resource.ts', 'utf8')).not.toContain(KIT_RESOURCE_LITERAL)
  })

  it('declares the reply of a command once, in the server ports', () => {
    expect(filesMatching(COMMAND_REPLY_DECLARATION)).toStrictEqual(['src/server/application/ports.ts'])
  })

  it('writes the trace line of a forged call once, in the client trace', () => {
    expect(filesMatching(FORGED_CALL_LINE)).toStrictEqual(['src/client/application/trace.ts'])
  })

  it('writes the walk over the keys of a locale once, in shared/locales', () => {
    expect(filesMatching(EVERY_KEY_DECLARATION)).toStrictEqual(['src/shared/locales/merge-locale.ts'])
  })

  it('writes the number of milliseconds in a second once for the server', () => {
    expect(filesMatching(MILLISECONDS_PER_SECOND_DECLARATION).filter((path) => path.startsWith('src/server'))).toStrictEqual(['src/server/application/time-units.ts'])
  })

  it('counts the UTF-8 bytes of a trace line with shared/utf8-byte-length, not a loop of its own', () => {
    expect(readFileSync('src/client/domain/trace-buffer.ts', 'utf8')).toMatch(UTF8_COUNTER)
    expect(readFileSync('src/client/domain/trace-buffer.ts', 'utf8')).not.toMatch(UTF8_LOOP_COPY)
  })

  it('fills the placeholders of the client messages with shared/locales, not a pattern of its own', () => {
    expect(readFileSync('src/client/application/glyph-set.ts', 'utf8')).not.toMatch(PLACEHOLDER_PATTERN_COPY)
  })

  it('guards the server locale reader with the shared guardedCall, not a block of its own', () => {
    expect(readFileSync('src/server/infrastructure/locales.ts', 'utf8')).not.toMatch(OWN_TRY_BLOCK)
  })
})
