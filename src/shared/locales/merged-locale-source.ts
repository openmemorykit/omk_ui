import { guardedCall, reportFailure, type FailureHandler } from '../guarded-call'
import type { LocaleSource } from '../ports'
import { isLocaleName } from './locale-name'
import type { LocaleWarning } from './locale-warning'
import { mergeLocale } from './merge-locale'
import type { LocaleFileReader } from './read-locale-file'
import type { LocaleBundle } from '../../protocol/to-page'

export interface MergedLocaleSourceOptions {
  readonly readFile: LocaleFileReader
  readonly onWarning: (warning: LocaleWarning) => void
  readonly includesKey?: (key: string) => boolean
  readonly onFailure?: FailureHandler
}

interface LoadedLocale {
  readonly bundle: LocaleBundle | null
  readonly isFinal: boolean
}

const LOCALE_CACHE_MAX = 16
const INVALID_NAME_CACHE_KEY = ''
const MERGE_OPERATION = 'merge locales'
const WARNING_OPERATION = 'report locale warning'

function everyKey(): boolean {
  return true
}

function ignoreFailure(): void {
  return undefined
}

function filtered(bundle: LocaleBundle, includesKey: (key: string) => boolean): LocaleBundle {
  const kept = Object.entries(bundle.messages).filter(([key]) => includesKey(key))
  return { language: bundle.language, messages: Object.fromEntries(kept) }
}

export function createMergedLocaleSource(options: MergedLocaleSourceOptions): LocaleSource {
  const includesKey = options.includesKey ?? everyKey
  const onFailure = options.onFailure ?? ignoreFailure
  const cache = new Map<string, LocaleBundle | null>()

  const load = (requested: string): LoadedLocale => {
    try {
      const merged = mergeLocale(options.readFile, requested, includesKey)
      merged.warnings.forEach((warning) => guardedCall(onFailure, WARNING_OPERATION, () => options.onWarning(warning), undefined))
      return { bundle: merged.bundle === null ? null : filtered(merged.bundle, includesKey), isFinal: true }
    } catch (failure) {
      reportFailure(onFailure, MERGE_OPERATION, failure)
      return { bundle: null, isFinal: false }
    }
  }

  return {
    read(locale) {
      const cacheKey = isLocaleName(locale) ? locale : INVALID_NAME_CACHE_KEY
      const cached = cache.get(cacheKey)
      if (cached !== undefined) return cached
      const loaded = load(locale)
      if (!loaded.isFinal) return loaded.bundle
      if (cache.size >= LOCALE_CACHE_MAX) cache.clear()
      cache.set(cacheKey, loaded.bundle)
      return loaded.bundle
    },
  }
}
