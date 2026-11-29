import type { LocaleBundle } from '../../protocol/to-page'
import { BASE_LANGUAGE, isLocaleName, LocalePath } from './locale-name'
import { LOCALE_WARNINGS_MAX, LocaleWarningKind, type LocaleWarning } from './locale-warning'
import { haveSamePlaceholders } from './placeholders'
import { LocaleFileStatus, readLocaleFile, type LocaleFileReader, type ReadLocaleFile } from './read-locale-file'

export type { LocaleFileReader } from './read-locale-file'

export interface MergedLocale {
  readonly bundle: LocaleBundle | null
  readonly warnings: readonly LocaleWarning[]
}

interface ChosenLanguage {
  readonly language: string
  readonly file: ReadLocaleFile | null
  readonly warnings: readonly LocaleWarning[]
}

type Messages = Map<string, string>

const REQUESTED_NAME_SHOWN_CHARS = 32
const NOT_SHOWABLE = /[^A-Za-z0-9._-]/g
const SHOWN_IN_PLACE = '?'

export function everyKey(): boolean {
  return true
}

function overlay(messages: Messages, base: ReadonlyMap<string, string>, file: string, entries: ReadonlyMap<string, unknown>, warnings: LocaleWarning[]): void {
  for (const [key, text] of entries) {
    const baseText = base.get(key)
    if (baseText === undefined) warnings.push({ kind: LocaleWarningKind.UnknownKey, file, key })
    else if (typeof text !== 'string') warnings.push({ kind: LocaleWarningKind.NotText, file, key })
    else if (!haveSamePlaceholders(baseText, text)) warnings.push({ kind: LocaleWarningKind.ParameterMismatch, file, key })
    else messages.set(key, text)
  }
}

function textsOf(file: ReadLocaleFile): ReadonlyMap<string, string> {
  return new Map([...file.entries].filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

function capped(warnings: readonly LocaleWarning[]): readonly LocaleWarning[] {
  if (warnings.length <= LOCALE_WARNINGS_MAX) return warnings
  const last = warnings[LOCALE_WARNINGS_MAX] as LocaleWarning
  return [...warnings.slice(0, LOCALE_WARNINGS_MAX), { kind: LocaleWarningKind.Truncated, file: last.file }]
}

function shownPath(requested: string): string {
  return LocalePath.language(requested.slice(0, REQUESTED_NAME_SHOWN_CHARS).replace(NOT_SHOWABLE, SHOWN_IN_PLACE))
}

function unavailable(requested: string, causes: readonly LocaleWarning[]): ChosenLanguage {
  return { language: BASE_LANGUAGE, file: null, warnings: [...causes, { kind: LocaleWarningKind.LanguageUnavailable, file: shownPath(requested) }] }
}

function chosenLanguage(readFile: LocaleFileReader, requested: string): ChosenLanguage {
  if (requested === BASE_LANGUAGE) return { language: BASE_LANGUAGE, file: null, warnings: [] }
  if (!isLocaleName(requested)) return unavailable(requested, [])
  const file = readLocaleFile(readFile, LocalePath.language(requested))
  if (file.status === LocaleFileStatus.Read) return { language: requested, file, warnings: [] }
  return unavailable(requested, file.warnings.filter((warning) => warning.kind !== LocaleWarningKind.FileUnreadable))
}

export function mergeLocale(readFile: LocaleFileReader, requested: string, includesKey: (key: string) => boolean = everyKey): MergedLocale {
  const english = readLocaleFile(readFile, LocalePath.language(BASE_LANGUAGE))
  if (english.status !== LocaleFileStatus.Read) return { bundle: null, warnings: english.warnings }
  const base = textsOf(english)
  const messages: Messages = new Map(base)
  const chosen = chosenLanguage(readFile, requested)
  const warnings: LocaleWarning[] = [...chosen.warnings]
  if (chosen.file !== null) overlay(messages, base, LocalePath.language(chosen.language), chosen.file.entries, warnings)
  const overridesPath = LocalePath.overrides(chosen.language)
  const overrides = readLocaleFile(readFile, overridesPath)
  if (overrides.status === LocaleFileStatus.Read) overlay(messages, base, overridesPath, overrides.entries, warnings)
  else if (overrides.status === LocaleFileStatus.Unusable) warnings.push(...overrides.warnings)
  const shown = warnings.filter((warning) => warning.key === undefined || includesKey(warning.key))
  return { bundle: { language: chosen.language, messages: Object.fromEntries(messages) }, warnings: capped(shown) }
}
