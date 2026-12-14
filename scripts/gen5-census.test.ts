import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS as NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { type CensusReplay, censusOf } from './gen5-census-count.ts'
import { censusMarkdown, effectRows } from './gen5-census-table.ts'

// The census of Gen 5 OU logs (#141): each replay's unplayed fallbacks by cause and effect, its
// messages and what becomes of them, or its refusal; then the table by effect. On the invented
// numbers of REPLAY_NUMBERS: Alice's Dugtrio meets Bob's Tyranitar.

/** 28 November 2026, 12:00 UTC, in seconds as Showdown's `uploadtime`. */
const UPLOADED = Date.UTC(2026, 10, 28, 12) / 1000

/** A replay JSON of generation `gen` with the given id and the log's lines after the leads. */
function replayJson(id: string, lines: readonly string[], gen = 5) {
  const log = [
    `|gen|${String(gen)}`,
    '|player|p1|Alice|1|',
    '|player|p2|Bob|2|',
    '|teamsize|p1|6',
    '|teamsize|p2|6',
    '|start',
    '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
    '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
    '|turn|1',
    ...lines,
  ]
  const format = `[Gen ${String(gen)}] OU`
  const formatid = `gen${String(gen)}ou`
  return {
    id,
    format,
    formatid,
    players: ['Alice', 'Bob'],
    log: log.join('\n'),
    uploadtime: UPLOADED,
  }
}

const TOXIC_SPIKES = replayJson('smogtours-gen5ou-1', [
  '|move|p2a: Tyranitar|Toxic Spikes|p1a: Dugtrio',
  '|-sidestart|p1: Alice|move: Toxic Spikes',
  '|turn|2',
  '|move|p1a: Dugtrio|Rapid Spin|p2a: Tyranitar',
  '|-damage|p2a: Tyranitar|90/100',
  '|-sideend|p1: Alice|Toxic Spikes|[from] move: Rapid Spin|[of] p1a: Dugtrio',
  '|turn|3',
])
const FORFEIT = replayJson('gen5ou-2', ['|-message|Bob forfeited.', '|win|Alice'])
const GEN9 = replayJson('gen9ou-3', [], 9)

describe('the census of one replay', () => {
  // Scene: three hand replays: Toxic Spikes set and cleared, a forfeit's message, a log of Gen 9.
  it('counts Toxic Spikes under no sequence, the forfeit as printed and the refusal with digits masked', () => {
    const [spikes, forfeit, gen9] = [TOXIC_SPIKES, FORFEIT, GEN9].map((json) =>
      censusOf(json, NUMBERS),
    )
    expect(spikes).toEqual({
      id: 'smogtours-gen5ou-1',
      date: '2026-11-28',
      tournament: true,
      unplayed: [
        { cause: 'no sequence', event: 'sideStart', effect: 'Toxic Spikes' },
        { cause: 'no sequence', event: 'sideEnd', effect: 'Toxic Spikes' },
      ],
      messages: [],
    })
    expect(forfeit).toMatchObject({
      tournament: false,
      unplayed: [],
      messages: [{ text: '<player> forfeited.', outcome: 'print' }],
    })
    expect(gen9).toEqual({
      id: 'gen9ou-3',
      date: '2026-11-28',
      tournament: false,
      refused: 'Black 2 plays Gen N to N battles; this one is Gen N',
    })
  })

  // Scene: Tyranitar's Heal Pulse heals Dugtrio; the heal names no effect, so it takes the move's.
  // A status move's heal of its own user plays since #141, so the scene heals the target.
  it('keys a heal with no [from] after Heal Pulse under Heal Pulse', () => {
    const json = replayJson('gen5ou-4', [
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|40/100',
      '|turn|2',
      '|move|p2a: Tyranitar|Heal Pulse|p1a: Dugtrio',
      '|-heal|p1a: Dugtrio|90/100',
    ])
    expect(censusOf(json, NUMBERS)).toMatchObject({
      unplayed: [{ cause: 'no sequence', event: 'heal', effect: 'Heal Pulse' }],
    })
  })

  it('refuses a file that is no replay', () => {
    expect(censusOf({ id: 'gen5ou-5' }, NUMBERS)).toMatchObject({
      id: 'gen5ou-5',
      date: 'unknown',
      refused: expect.stringContaining('replay JSON lacks') as unknown,
    })
  })
})

/** A census entry of `id` with `effects` unplayed, each once under no sequence. */
const entry = (id: string, ...effects: string[]): CensusReplay => ({
  id,
  date: '2026-11-28',
  tournament: false,
  unplayed: effects.map((effect) => ({ cause: 'no sequence', event: 'damage', effect })),
  messages: [],
})

describe('the table by effect', () => {
  // Scene: eleven replays; Spikes in two and twice in one, Rocky Helmet in one. One replay in ten
  // is more than 1.1 replays.
  it('sorts the effects by replays and marks those above one replay in ten', () => {
    const census = [
      entry('a', 'Spikes', 'Spikes', 'Rocky Helmet'),
      entry('b', 'Spikes'),
      ...'cdefghijk'.split('').map((id) => entry(id)),
    ]
    expect(effectRows(census)).toEqual([
      { effect: 'Spikes', causes: ['no sequence'], replays: 2, lines: 3, above: true },
      { effect: 'Rocky Helmet', causes: ['no sequence'], replays: 1, lines: 1, above: false },
    ])
  })

  it('prints the effects, the messages, the refusals and the replays as Markdown', () => {
    const census = [TOXIC_SPIKES, FORFEIT, GEN9].map((json) => censusOf(json, NUMBERS))
    const lines = censusMarkdown(census).split('\n')
    // The folder may hold singles, doubles or VGC: the headline names no tier.
    expect(lines[0]).toBe('# The census of Gen 5 replays')
    expect(lines).toContain(
      '3 replays: 1 tournament, 2 ladder, uploaded 2026-11-28 to 2026-11-28. One replay in ten is more than 0.3 replays.',
    )
    expect(lines).toContain('| 1 | 2 | 33 % | yes | Toxic Spikes | no sequence |')
    expect(lines).toContain('| 1 | 1 | `<player> forfeited.` | print |')
    expect(lines).toContain('| gen9ou-3 | Black 2 plays Gen N to N battles; this one is Gen N |')
    expect(lines).toContain('| smogtours-gen5ou-1 | 2026-11-28 | tournament | 2 |')
    expect(lines).toContain('| gen9ou-3 | 2026-11-28 | ladder | refused |')
  })
})
