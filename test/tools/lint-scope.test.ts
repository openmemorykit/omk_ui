import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const LINT_TIMEOUT_MS = 30_000
const LINTED = ['tools/zip.mjs', 'tools/sizes.mjs', 'tools/export-build.mjs', 'tools/eslint-rules/no-html-comments.mjs', 'test/tools/sizes.test.ts', 'test/tools/export-build.test.ts']
const CAPTURE_FILES_LEFT_TO_THE_CAPTURE_TASK = ['tools/capture.mjs', 'tools/capture/matrix.mjs', 'test/tools/capture-serve.test.ts']
const COMMENTED_TOOL = '// why\nexport const value = 1\n'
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

  it('refuses a string literal in a comparison in a tool', async () => {
    const [result] = await new ESLint().lintText(STRING_COMPARISON_TOOL, { filePath: 'tools/sample.mjs' })
    expect(result?.messages.map((message) => message.ruleId)).toContain('no-restricted-syntax')
  }, LINT_TIMEOUT_MS)
})
