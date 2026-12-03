import { CallStatus, ContractErrorCode, ContractVersion, LABEL_MAX_LENGTH, NotificationTone, type ContractError } from '@openmemorykit/ui/contract'
import { ALL_CLIENTS } from '../ports'
import { MILLISECONDS_PER_SECOND } from '../time-units'
import { OmkSubcommand } from '../omk-subcommand'
import { relayNotification } from '../server-notify'
import type { ServerContext } from '../server-context'
import { EVERYBODY, isPlayerId, NOTIFICATION_DURATION_MAX_SECONDS, NOTIFICATION_DURATION_MIN_SECONDS, resolvePlayer, usageLines, type SubcommandHandler } from './command-arguments'

const WORD_SEPARATOR = ' '
const ERROR_SEPARATOR = ', '
const MIN_ARGUMENTS = 3
const TITLE_PATH = 'title'
const DURATION_OPTION_PREFIX = '--duree='
const DURATION_SECONDS_PATTERN = /^\d{1,2}$/
const TONES = new Set<string>(Object.values(NotificationTone))

interface NotifyWords {
  readonly durationMs: number | null
  readonly words: readonly string[]
}

function isTone(value: string): value is NotificationTone {
  return TONES.has(value)
}

function durationOf(option: string): number | null {
  const raw = option.slice(DURATION_OPTION_PREFIX.length)
  const seconds = DURATION_SECONDS_PATTERN.test(raw) ? Number(raw) : Number.NaN
  const isAllowed = seconds >= NOTIFICATION_DURATION_MIN_SECONDS && seconds <= NOTIFICATION_DURATION_MAX_SECONDS
  return isAllowed ? seconds * MILLISECONDS_PER_SECOND : null
}

function splitDurationAndText(afterTone: readonly string[]): NotifyWords | null {
  const [first = '', ...others] = afterTone
  if (!first.startsWith(DURATION_OPTION_PREFIX)) return { durationMs: null, words: afterTone }
  const durationMs = durationOf(first)
  return durationMs === null || others.length === 0 ? null : { durationMs, words: others }
}

function describeError(context: ServerContext, error: ContractError, title: string): string {
  if (error.path !== TITLE_PATH || error.code !== ContractErrorCode.TooLong) return `${error.path} (${error.code})`
  return context.log.translate('log.command.notifyTitleTooLong', { path: error.path, length: title.length, max: LABEL_MAX_LENGTH })
}

export const notifyCommand: SubcommandHandler = (context, args) => {
  const [rawTarget = '', tone = '', ...afterTone] = args
  const isEverybody = rawTarget === EVERYBODY
  const message = splitDurationAndText(afterTone)
  if (args.length < MIN_ARGUMENTS || message === null || !isTone(tone) || (!isEverybody && !isPlayerId(rawTarget))) return usageLines(context, OmkSubcommand.Notify)
  const target = isEverybody ? { player: ALL_CLIENTS } : resolvePlayer(context, OmkSubcommand.Notify, rawTarget)
  if (target.player === undefined) return target.refusal
  const title = message.words.join(WORD_SEPARATOR)
  const duration = message.durationMs === null ? {} : { durationMs: message.durationMs }
  const result = relayNotification(context, target.player, { version: ContractVersion.V1, tone, title, ...duration })
  const { translate } = context.log
  if (result.status === CallStatus.Refused) return [translate('log.command.notifyRefused', { errors: result.errors.map((error) => describeError(context, error, title)).join(ERROR_SEPARATOR) })]
  return [translate('log.command.notify', { tone, target: isEverybody ? translate('log.trace.allPlayers') : String(target.player) })]
}
