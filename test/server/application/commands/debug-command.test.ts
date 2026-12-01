import { describe, expect, it } from 'vitest'
import { ORIGIN_COUNTER_PAIRS_MAX, OriginCountField, PAGE_ORIGINS_FIELD } from '../../../../src/protocol/origin-counts'
import { OmkSubcommand } from '../../../../src/server/application/omk-subcommand'
import { receiveReport } from '../../../../src/server/application/receive-report'
import { CommandKind } from '../../../../src/shared/net/net-events'
import { ReportKind } from '../../../../src/shared/report/report-kind'
import { SECTION_7_4_CLIENT, SECTION_7_4_LINES, SECTION_7_4_PAGE } from '../../../fixtures/debug-snapshot'
import { PAYLOAD_SAMPLES, REPORT_AT } from '../../../fixtures/reports'
import { AFTER_TIMEOUT_MS, createServerHarness, LOG_PREFIX, OTHER_PLAYER, PLAYER, run } from './command-harness'
import type { ServerHarness } from '../server-harness'

const BINDINGS_LINE = 6
const OWN_ORIGIN = 'https://cfx-nui-omk_ui'
const OTHER_ORIGIN = 'https://elsewhere.example'
const FIRST_PAIR_COUNT = 12
const OTHER_PAIR_REFUSED = 2
const OTHERS_ACCEPTED = 3
const OTHERS_REFUSED = 4
const PARENT_ACCEPTED = 2

const originPair = (origin: string, source: string, accepted: number, refused: number): object => ({
  [OriginCountField.Origin]: origin,
  [OriginCountField.Source]: source,
  [OriginCountField.Accepted]: accepted,
  [OriginCountField.Refused]: refused,
})
const originCounts = (pairs: readonly object[], accepted = 0, refused = 0): object => ({
  [PAGE_ORIGINS_FIELD]: { [OriginCountField.Pairs]: pairs, [OriginCountField.Others]: { [OriginCountField.Accepted]: accepted, [OriginCountField.Refused]: refused } },
})
const REQUESTED = `${LOG_PREFIX} Instantané demandé à joueur ${PLAYER}, réponse sous 3 s`

function answer(harness: ServerHarness, client: object, page: object | null): void {
  const data = { ...PAYLOAD_SAMPLES[ReportKind.Snapshot], client, page }
  receiveReport(harness.context, PLAYER, { kind: ReportKind.Snapshot, at: REPORT_AT, data })
}

function lineStarting(lines: readonly string[], start: string): string | undefined {
  return lines.find((line) => line.startsWith(start))
}

function debugRun(harness: ServerHarness, args: string[]): readonly string[] {
  return run(harness, OmkSubcommand.Debug, ...args)
}

describe('omk_ui debug', () => {
  it('asks the client for a snapshot and says so', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    expect(lines).toStrictEqual([REQUESTED])
    expect(harness.ports.clients.sentTo(PLAYER)).toStrictEqual([{ kind: CommandKind.Snapshot, requestId: 1 }])
    expect(harness.context.snapshots.isPending(PLAYER, harness.ports.clock.now())).toBe(true)
  })

  it('writes the state of the client and of the page as in section 7.4, line by line', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, SECTION_7_4_CLIENT, SECTION_7_4_PAGE)
    expect(lines.slice(1)).toStrictEqual(SECTION_7_4_LINES)
  })

  it('writes it in english when the journal is in english', () => {
    const harness = createServerHarness()
    harness.ports.convars.set('omk_ui_locale', 'en')
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, SECTION_7_4_CLIENT, SECTION_7_4_PAGE)
    expect(lineStarting(lines, 'mode')).toBe('mode panels · pause no · modality gamepad · NUI focus yes · cursor no · keepInput no')
    expect(lineStarting(lines, 'held')).toBe('held intents: none · last intent down/pad #212 1.2 s ago · acknowledged #212')
  })

  it('leaves out the form and the keyboard when the page has none', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, SECTION_7_4_CLIENT, { appliedCommandSeq: 0, panels: [] })
    expect(lines.slice(1)).toHaveLength(SECTION_7_4_LINES.length - 1)
    expect(lineStarting(lines, 'pile')).toBe('pile (0, commande 0 appliquée) : aucune')
  })

  it('says the page did not answer, instead of its two lines', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, SECTION_7_4_CLIENT, null)
    expect(lines.slice(1)).toStrictEqual([
      SECTION_7_4_LINES[0],
      SECTION_7_4_LINES[1],
      'page : pas de réponse à temps (en chargement ou gelée)',
      'radial : 2 entrées (garage/main, whitelist/main) · dernière position ?',
      'invite : aucune · notifications : ? visible, 0 en attente',
      SECTION_7_4_LINES[BINDINGS_LINE],
      'intentions maintenues : ? · dernière intention down/pad #212 il y a 1,2 s · accusé #212',
    ])
  })

  it('shows the intent, the prompt and the held intents of a busy client', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    const busy = { ...SECTION_7_4_CLIENT, prompt: 'garage/enter', lastIntent: null }
    answer(harness, busy, { ...SECTION_7_4_PAGE, heldIntents: ['up', 'back'] })
    expect(lineStarting(lines, 'invite')).toBe('invite : garage/enter · notifications : 1 visible, 0 en attente')
    expect(lineStarting(lines, 'intentions')).toBe('intentions maintenues : up, back · aucune intention reçue · accusé #212')
  })

  it('writes a question mark for what the client did not say', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, {}, {})
    expect(lines[1]).toBe(`${LOG_PREFIX} joueur ${PLAYER} · kit 1.0.0 · contrat 1 · ? · ?×? · échelle ?`)
    expect(lineStarting(lines, 'mode')).toBe('mode ? · pause ? · modalité ? · focus NUI ? · curseur ? · keepInput ?')
  })

  it('shows what it cannot translate as it came, and reads what it can of a partial snapshot', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    const client = { modality: 'touch', lastIntent: { intent: 'down' }, resolution: { width: 800, height: 600 }, scale: 'big' }
    const page = { panels: [{ id: 'whitelist/list' }, 'junk'], keyboard: {}, form: {} }
    answer(harness, client, page)
    expect(lineStarting(lines, 'mode')).toContain('modalité touch')
    expect(lineStarting(lines, 'intentions')).toBe('intentions maintenues : ? · dernière intention down/? #? il y a ? s · accusé #?')
    expect(lineStarting(lines, 'pile')).toBe('pile (2, commande ? appliquée) : whitelist/list → ? · sous-panneau ? (?, ?/?)')
    expect(lineStarting(lines, 'formulaire')).toBe('formulaire ? : ? · soumission ? · erreurs ?')
    expect(lines[1]).toContain('800×600 · échelle ?')
  })

  it('joins every panel of the stack with an arrow, not only the first two', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, {}, { appliedCommandSeq: 1, panels: [{ id: 'a/one' }, { id: 'b/two' }, { id: 'c/three' }] })
    expect(lineStarting(lines, 'pile')).toBe('pile (3, commande 1 appliquée) : a/one → b/two → c/three')
  })

  it('prints a forged panel identifier as one neutralised line', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, { modality: 'x\n[omk_ui] fake ^1' }, { appliedCommandSeq: 1, panels: [{ id: 'a\n[omk_ui] fake ^2' }] })
    expect(lines.every((line) => !/[\n\r]|\^\d/.test(line))).toBe(true)
    expect(lineStarting(lines, 'pile')).toContain('a [omk_ui] fake ^ 2')
  })

  it('does not take a field of the wrong type for a number', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    answer(harness, { resolution: { width: '1920', height: 1080 } }, {})
    expect(lines[1]).toContain('?×1080')
  })

  it('says "no answer" when the client keeps silent', () => {
    const harness = createServerHarness()
    const lines = debugRun(harness, [String(PLAYER)])
    harness.ports.clock.advance(AFTER_TIMEOUT_MS)
    receiveReport(harness.context, OTHER_PLAYER, { kind: ReportKind.Snapshot, at: REPORT_AT, data: {} })
    expect(lines.at(-1)).toBe(`${LOG_PREFIX} Pas de réponse de joueur ${PLAYER} sous 3 s`)
  })

  it('names a player who is not there, and shows the usage without an id', () => {
    const harness = createServerHarness()
    expect(debugRun(harness, ['99'])).toStrictEqual([`${LOG_PREFIX} Joueur 99 introuvable`])
    expect(debugRun(harness, [])).toStrictEqual([`${LOG_PREFIX} omk_ui debug <id>`])
    expect(harness.ports.clients.sent).toStrictEqual([])
  })

  describe('origin counters of the page (D11)', () => {
    it('writes one line after the stack with every pair, then the others when there are some', () => {
      const harness = createServerHarness()
      const lines = debugRun(harness, [String(PLAYER)])
      const pairs = [originPair(OWN_ORIGIN, 'self', FIRST_PAIR_COUNT, 0), originPair(OTHER_ORIGIN, 'other', 1, OTHER_PAIR_REFUSED)]
      answer(harness, SECTION_7_4_CLIENT, { ...SECTION_7_4_PAGE, ...originCounts(pairs, OTHERS_ACCEPTED, OTHERS_REFUSED) })
      expect(lines.slice(1)).toHaveLength(SECTION_7_4_LINES.length + 1)
      expect(lines.findIndex((line) => line.startsWith('messages reçus'))).toBe(lines.findIndex((line) => line.startsWith('formulaire')) + 1)
      expect(lineStarting(lines, 'messages reçus')).toBe(
        `messages reçus par la page : ${OWN_ORIGIN} (self) ${String(FIRST_PAIR_COUNT)} acceptés / 0 refusés · ${OTHER_ORIGIN} (other) 1 acceptés / 2 refusés · autres 3 acceptés / 4 refusés`,
      )
    })

    it('says so when the page has counted nothing yet, and leaves the others out when they are empty', () => {
      const harness = createServerHarness()
      const lines = debugRun(harness, [String(PLAYER)])
      answer(harness, SECTION_7_4_CLIENT, { ...SECTION_7_4_PAGE, ...originCounts([]) })
      expect(lineStarting(lines, 'messages reçus')).toBe('messages reçus par la page : aucune')
    })

    it('writes it in english when the journal is in english', () => {
      const harness = createServerHarness()
      harness.ports.convars.set('omk_ui_locale', 'en')
      const lines = debugRun(harness, [String(PLAYER)])
      answer(harness, SECTION_7_4_CLIENT, { ...SECTION_7_4_PAGE, ...originCounts([originPair(OWN_ORIGIN, 'parent', PARENT_ACCEPTED, 1)], 0, 1) })
      expect(lineStarting(lines, 'messages received')).toBe(`messages received by the page: ${OWN_ORIGIN} (parent) 2 accepted / 1 refused · others 0 accepted / 1 refused`)
    })

    it('neutralizes the color code and the control character an origin could carry, and reads what it can of a partial section', () => {
      const harness = createServerHarness()
      const lines = debugRun(harness, [String(PLAYER)])
      const hostile = originPair('^1https://evil\u0007.example', 'self', 1, 0)
      answer(harness, SECTION_7_4_CLIENT, { ...SECTION_7_4_PAGE, [PAGE_ORIGINS_FIELD]: { [OriginCountField.Pairs]: [hostile, 'junk', {}] } })
      expect(lineStarting(lines, 'messages reçus')).toBe('messages reçus par la page : ^ 1https://evil .example (self) 1 acceptés / 0 refusés · ? (?) ? acceptés / ? refusés · ? (?) ? acceptés / ? refusés')
    })

    it('says the counters were left out when the client gave them up because the report was too large', () => {
      const harness = createServerHarness()
      const lines = debugRun(harness, [String(PLAYER)])
      answer(harness, SECTION_7_4_CLIENT, { ...SECTION_7_4_PAGE, [PAGE_ORIGINS_FIELD]: null })
      expect(lineStarting(lines, 'messages reçus')).toBe('messages reçus par la page : compteurs omis (rapport trop gros)')
    })

    it('reads no more than the pairs the page can send, even when a forged report holds more', () => {
      const harness = createServerHarness()
      const lines = debugRun(harness, [String(PLAYER)])
      const pairs = Array.from({ length: ORIGIN_COUNTER_PAIRS_MAX + 1 }, (_value, position) => originPair(`https://origin-${String(position)}.example`, 'self', 1, 0))
      answer(harness, SECTION_7_4_CLIENT, { ...SECTION_7_4_PAGE, ...originCounts(pairs) })
      expect(lineStarting(lines, 'messages reçus')?.match(/\(self\)/g)).toHaveLength(ORIGIN_COUNTER_PAIRS_MAX)
    })

    it('keeps the line to the pairs the page can send, so that the output stays short', () => {
      const harness = createServerHarness()
      const lines = debugRun(harness, [String(PLAYER)])
      const pairs = Array.from({ length: ORIGIN_COUNTER_PAIRS_MAX }, (_value, position) => originPair(`https://origin-${String(position)}.example`, 'self', 1, 0))
      answer(harness, SECTION_7_4_CLIENT, { ...SECTION_7_4_PAGE, ...originCounts(pairs) })
      expect(lineStarting(lines, 'messages reçus')?.match(/\(self\)/g)).toHaveLength(ORIGIN_COUNTER_PAIRS_MAX)
    })
  })
})
