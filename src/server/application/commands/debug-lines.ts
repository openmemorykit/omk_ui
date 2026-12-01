import { hasOwnKey } from '@openmemorykit/core/shared'
import { ContractVersion } from '@openmemorykit/ui/contract'
import { Modality } from '../../../protocol/intents'
import { ORIGIN_COUNTER_PAIRS_MAX, OriginCountField, PAGE_ORIGINS_FIELD } from '../../../protocol/origin-counts'
import {
  ClientSnapshotField,
  FormField,
  KeyboardField,
  LastIntentField,
  PageSnapshotField,
  ResolutionField,
  SnapshotPanelField,
} from '../../../shared/report/snapshot-fields'
import type { ServerContext } from '../server-context'
import { UNKNOWN_VALUE, type LogKey } from '../server-log'
import type { SnapshotPayload } from '../snapshot-requests'
import { asSection, flagOf, listOf, numberOf, sectionOf, textOf, textsOf, type Section } from './snapshot-reading'
import { MILLISECONDS_PER_SECOND } from '../time-units'

const MODALITY_KEYS = new Map<string, LogKey>([
  [Modality.KeyboardMouse, 'log.modality.keyboardMouse'],
  [Modality.Gamepad, 'log.modality.gamepad'],
])
const PANEL_SEPARATOR = ' → '
const SECTION_SEPARATOR = ' · '
const LIST_SEPARATOR = ', '
const SCALE_DIGITS = 2
const AGO_DIGITS = 1

interface Reading {
  readonly context: ServerContext
  readonly client: Section
  readonly page: Section
}

const shown = (value: string | number | null): string | number => value ?? UNKNOWN_VALUE

function yesOrNo({ context }: Reading, flag: boolean | null): string {
  if (flag === null) return UNKNOWN_VALUE
  return context.log.translate(flag ? 'log.word.yes' : 'log.word.no')
}

function decimal({ context }: Reading, value: number | null, digits: number): string {
  if (value === null) return UNKNOWN_VALUE
  return value.toFixed(digits).replace('.', context.log.translate('log.format.decimalSeparator'))
}

function listOrNone({ context }: Reading, values: readonly string[]): string {
  return values.length === 0 ? context.log.translate('log.word.none') : values.join(LIST_SEPARATOR)
}

function modalityName({ context }: Reading, modality: string | null): string {
  if (modality === null) return UNKNOWN_VALUE
  const key = MODALITY_KEYS.get(modality)
  return key === undefined ? modality : context.log.translate(key)
}

function headerLine(reading: Reading, player: number): string {
  const resolution = sectionOf(reading.client, ClientSnapshotField.Resolution)
  return reading.context.log.translate('log.debug.header', {
    player,
    kitVersion: reading.context.kitVersion,
    contractVersion: ContractVersion.V1,
    locale: shown(textOf(reading.client, ClientSnapshotField.Locale)),
    width: shown(numberOf(resolution, ResolutionField.Width)),
    height: shown(numberOf(resolution, ResolutionField.Height)),
    scale: decimal(reading, numberOf(reading.client, ClientSnapshotField.Scale), SCALE_DIGITS),
  })
}

function stateLine(reading: Reading): string {
  const { client } = reading
  return reading.context.log.translate('log.debug.state', {
    mode: shown(textOf(client, ClientSnapshotField.Mode)),
    paused: yesOrNo(reading, flagOf(client, ClientSnapshotField.Paused)),
    modality: modalityName(reading, textOf(client, ClientSnapshotField.Modality)),
    focus: yesOrNo(reading, flagOf(client, ClientSnapshotField.Focus)),
    cursor: yesOrNo(reading, flagOf(client, ClientSnapshotField.Cursor)),
    keepInput: yesOrNo(reading, flagOf(client, ClientSnapshotField.KeepInput)),
  })
}

function panelText(entry: unknown): string {
  const panel = asSection(entry)
  const focus = textOf(panel, SnapshotPanelField.Focus)
  const id = String(shown(textOf(panel, SnapshotPanelField.Id)))
  return focus === null ? id : `${id} [focus ${focus}]`
}

function keyboardText(reading: Reading): string[] {
  const keyboard = sectionOf(reading.page, PageSnapshotField.Keyboard)
  if (keyboard === null) return []
  return [
    reading.context.log.translate('log.debug.keyboardPanel', {
      name: shown(textOf(keyboard, KeyboardField.Name)),
      layer: shown(textOf(keyboard, KeyboardField.Layer)),
      length: shown(numberOf(keyboard, KeyboardField.Length)),
      max: shown(numberOf(keyboard, KeyboardField.Max)),
    }),
  ]
}

function stackLine(reading: Reading): string {
  const panels = (listOf(reading.page, PageSnapshotField.Panels) ?? []).map(panelText)
  const stack = [panels.length === 0 ? reading.context.log.translate('log.word.none') : panels.join(PANEL_SEPARATOR), ...keyboardText(reading)]
  return reading.context.log.translate('log.debug.stack', {
    depth: panels.length,
    commandSeq: shown(numberOf(reading.page, PageSnapshotField.AppliedCommandSeq)),
    panels: stack.join(SECTION_SEPARATOR),
  })
}

function formLines(reading: Reading): string[] {
  const form = sectionOf(reading.page, PageSnapshotField.Form)
  if (form === null) return []
  return [
    reading.context.log.translate('log.debug.form', {
      panel: shown(textOf(form, FormField.Panel)),
      state: shown(textOf(form, FormField.State)),
      submission: shown(numberOf(form, FormField.Submission)),
      errors: shown(numberOf(form, FormField.Errors)),
    }),
  ]
}

function originPairText(reading: Reading, pair: Section): string {
  return reading.context.log.translate('log.debug.originPair', {
    origin: shown(textOf(pair, OriginCountField.Origin)),
    source: shown(textOf(pair, OriginCountField.Source)),
    accepted: shown(numberOf(pair, OriginCountField.Accepted)),
    refused: shown(numberOf(pair, OriginCountField.Refused)),
  })
}

function originOthersText(reading: Reading, others: Section): string[] {
  const accepted = numberOf(others, OriginCountField.Accepted)
  const refused = numberOf(others, OriginCountField.Refused)
  if (others === null || (accepted === 0 && refused === 0)) return []
  return [reading.context.log.translate('log.debug.originOthers', { accepted: shown(accepted), refused: shown(refused) })]
}

function originLines(reading: Reading): string[] {
  const origins = sectionOf(reading.page, PAGE_ORIGINS_FIELD)
  if (origins === null) return reading.page !== null && hasOwnKey(reading.page, PAGE_ORIGINS_FIELD) ? [reading.context.log.translate('log.debug.originsOmitted')] : []
  const pairs = (listOf(origins, OriginCountField.Pairs) ?? []).slice(0, ORIGIN_COUNTER_PAIRS_MAX).map((pair) => originPairText(reading, asSection(pair)))
  const counted = [...pairs, ...originOthersText(reading, sectionOf(origins, OriginCountField.Others))]
  const text = counted.length === 0 ? reading.context.log.translate('log.word.none') : counted.join(SECTION_SEPARATOR)
  return [reading.context.log.translate('log.debug.origins', { pairs: text })]
}

function radialLine(reading: Reading): string {
  const entries = textsOf(reading.client, ClientSnapshotField.RadialEntries) ?? []
  return reading.context.log.translate('log.debug.radial', {
    count: entries.length,
    entries: entries.join(LIST_SEPARATOR),
    position: shown(numberOf(reading.page, PageSnapshotField.RadialPosition)),
  })
}

function promptLine(reading: Reading): string {
  const { client, context } = reading
  return context.log.translate('log.debug.prompt', {
    prompt: textOf(client, ClientSnapshotField.Prompt) ?? context.log.translate('log.word.none'),
    visible: shown(numberOf(reading.page, PageSnapshotField.NotificationsVisible)),
    queued: shown(numberOf(client, ClientSnapshotField.NotificationsQueued)),
  })
}

function bindingsLine(reading: Reading): string {
  const { client, context } = reading
  return context.log.translate('log.debug.bindings', {
    radialKey: shown(textOf(client, ClientSnapshotField.RadialKey)),
    interactKey: shown(textOf(client, ClientSnapshotField.InteractKey)),
    glyphSet: shown(textOf(client, ClientSnapshotField.GlyphSet)),
  })
}

function intentsLine(reading: Reading): string {
  const { client, context } = reading
  const heldIntents = textsOf(reading.page, PageSnapshotField.HeldIntents)
  const held = heldIntents === null ? UNKNOWN_VALUE : listOrNone(reading, heldIntents)
  const ack = shown(numberOf(client, ClientSnapshotField.AckSeq))
  const last = sectionOf(client, ClientSnapshotField.LastIntent)
  if (last === null) return context.log.translate('log.debug.intentsNone', { held, ack })
  const agoMs = numberOf(last, LastIntentField.AgoMs)
  return context.log.translate('log.debug.intents', {
    held,
    ack,
    intent: `${shown(textOf(last, LastIntentField.Intent))}/${shown(textOf(last, LastIntentField.Source))}`,
    seq: shown(numberOf(last, LastIntentField.Seq)),
    ago: decimal(reading, agoMs === null ? null : agoMs / MILLISECONDS_PER_SECOND, AGO_DIGITS),
  })
}

export function debugLines(context: ServerContext, player: number, snapshot: SnapshotPayload): readonly string[] {
  const reading: Reading = { context, client: asSection(snapshot.client), page: asSection(snapshot.page) }
  const pageLines = reading.page === null ? [context.log.translate('log.debug.pageMissing')] : [stackLine(reading), ...formLines(reading), ...originLines(reading)]
  return [
    headerLine(reading, player),
    stateLine(reading),
    ...pageLines,
    radialLine(reading),
    promptLine(reading),
    bindingsLine(reading),
    intentsLine(reading),
  ]
}
