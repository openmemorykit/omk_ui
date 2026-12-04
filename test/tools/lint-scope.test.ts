import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const LINT_TIMEOUT_MS = 30_000
const LINTED = ['tools/zip.mjs', 'tools/sizes.mjs', 'tools/export-build.mjs', 'tools/eslint-rules/no-html-comments.mjs', 'test/tools/sizes.test.ts', 'test/tools/export-build.test.ts']
const CAPTURE_FILES_LEFT_TO_THE_CAPTURE_TASK = ['tools/capture.mjs', 'tools/capture/matrix.mjs', 'test/tools/capture-serve.test.ts']
const COMMENTED_TOOL = '// why\nexport const value = 1\n'
const DOUBLE_BLANK_TOOL = 'export const first = 1\n\n\nexport const second = 2\n'
const TYPO_TOOL = 'export const value = missingName\n'
const MAGIC_NUMBER_TOOL = 'export const value = (size) => size * 42\n'
const ZIP_OFFSET_TOOL = 'export const value = (size) => size + 42\n'
const PAGE_GLOBAL_TOOL = 'export const title = () => document.title\n'
const STRING_COMPARISON_TOOL = "export const same = (name) => name === 'x'\n"

describe('lint scope of the tools', () => {
  it.each(LINTED)('lints %s', async (path) => {
    expect(await new ESLint().isPathIgnored(path)).toBe(false)
  })

  it.each(CAPTURE_FILES_LEFT_TO_THE_CAPTURE_TASK)('leaves %s out, for the capture task to take back', async (path) => {
    expect(await new ESLint().isPathIgnored(path)).toBe(true)
  })

  it('refuses a comment in a tool', async () => {
    const [result] = await new ESLint().lintText(COMMENTED_TOOL, { filePath: 'tools/sample.mjs' })
    expect(result?.messages.map((message) => message.ruleId)).toContain('local/no-comments')
  }, LINT_TIMEOUT_MS)

  it('refuses two blank lines in a row in a tool', async () => {
    const [result] = await new ESLint().lintText(DOUBLE_BLANK_TOOL, { filePath: 'tools/sample.mjs' })
    expect(result?.messages.map((message) => message.ruleId)).toContain('no-multiple-empty-lines')
  }, LINT_TIMEOUT_MS)

  it('refuses a name that is not defined in a tool, so that a typo is found', async () => {
    const [result] = await new ESLint().lintText(TYPO_TOOL, { filePath: 'tools/sample.mjs' })
    expect(result?.messages.map((message) => message.ruleId)).toContain('no-undef')
  }, LINT_TIMEOUT_MS)

  it('knows the globals of Node in a tool', async () => {
    const [result] = await new ESLint().lintText('export const argument = process.argv[1] ?? Buffer.from(String(URL))\n', { filePath: 'tools/sample.mjs' })
    expect(result?.messages.map((message) => message.ruleId)).not.toContain('no-undef')
  }, LINT_TIMEOUT_MS)

  it('refuses a magic number in a tool', async () => {
    const [result] = await new ESLint().lintText(MAGIC_NUMBER_TOOL, { filePath: 'tools/sample.mjs' })
    expect(result?.messages.map((message) => message.ruleId)).toContain('@typescript-eslint/no-magic-numbers')
  }, LINT_TIMEOUT_MS)

  it('refuses a magic number in zip.mjs like in any tool, the offsets of the format being named constants (t3 M4)', async () => {
    const [zip] = await new ESLint().lintText(ZIP_OFFSET_TOOL, { filePath: 'tools/zip.mjs' })
    expect(zip?.messages.map((message) => message.ruleId)).toContain('@typescript-eslint/no-magic-numbers')
  }, LINT_TIMEOUT_MS)

  it('does not know the globals of the page in the Node part of capture-aim.mjs (t3 M4)', async () => {
    const [aim] = await new ESLint().lintText(PAGE_GLOBAL_TOOL, { filePath: 'tools/capture-aim.mjs' })
    expect(aim?.messages.map((message) => message.ruleId)).toContain('no-undef')
  }, LINT_TIMEOUT_MS)

  it('refuses a string literal in a comparison in a tool', async () => {
    const [result] = await new ESLint().lintText(STRING_COMPARISON_TOOL, { filePath: 'tools/sample.mjs' })
    expect(result?.messages.map((message) => message.ruleId)).toContain('no-restricted-syntax')
  }, LINT_TIMEOUT_MS)
})
