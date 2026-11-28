import { hasOwnKey, isRecord } from '@openmemorykit/core/shared'
import type { FromPage } from '../../protocol/from-page'
import { ReportKind } from '../../shared/report/report-kind'
import type { RandomSource } from './ports'
import { ONE_LINE_PER_MINUTE_MS, traceLimited } from './trace'
import type { UseCaseContext } from './use-case-context'

export const SESSION_TOKEN_FIELD = 'sessionToken'
const TOKEN_RADIX = 36
const TOKEN_DRAWS = 3
const TOKEN_SEPARATOR = '.'

function tokenPart(random: RandomSource): string {
  return Math.floor(random.next() * Number.MAX_SAFE_INTEGER).toString(TOKEN_RADIX)
}

export function freshToken(random: RandomSource, readyCount: number): string {
  const drawn = Array.from({ length: TOKEN_DRAWS }, () => tokenPart(random))
  return [readyCount.toString(TOKEN_RADIX), ...drawn].join(TOKEN_SEPARATOR)
}

function carriesToken(body: unknown, token: string | null): boolean {
  return token !== null && isRecord(body) && hasOwnKey(body, SESSION_TOKEN_FIELD) && body[SESSION_TOKEN_FIELD] === token
}

export function isAuthenticPageCallback(context: UseCaseContext, call: FromPage, body: unknown): boolean {
  const { ports, store } = context
  if (carriesToken(body, store.read().link.token)) return true
  traceLimited(ports, store, { at: ports.clock.now(), kind: ReportKind.ForgedCall, data: { call } }, `${ReportKind.ForgedCall}:${call}`, ONE_LINE_PER_MINUTE_MS)
  return false
}
