import { printable } from '@openmemorykit/core/shared'
import type { LocaleWarning } from '../../shared/locales/locale-warning'
import { CONSOLE_PREFIX } from './limited-console'

export function localeWarningLine(warning: LocaleWarning): string {
  const key = warning.key === undefined ? '' : `, key ${printable(warning.key)}`
  return `${CONSOLE_PREFIX} language file ${printable(warning.file)}: ${warning.kind}${key}`
}
