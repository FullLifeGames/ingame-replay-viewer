import { readdirSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { type CensusReplay, censusOf, lineKey, maskNames } from './gen3-census-count.ts'
import { censusMarkdown, censusRows } from './gen3-census-table.ts'
import { replaysIn } from './gen3-census.ts'

// The census of fetched logs against the Gen 3 battle script and stream (#171): per replay, its
// lines that are not shown (an unsupported line by its kind, a phrase or mechanic fallback by its
// detail) or its refusal; then the table by line and generation. Its output holds counts, line
// kinds and format names, no player, nickname or replay id.

/** 28 November 2026, 12:00 UTC, in seconds as Showdown's `uploadtime`. */
const UPLOADED = Date.UTC(2026, 10, 28, 12) / 1000

/** A replay JSON of generation `gen` with the given lines after the leads. */
function replayJson(lines: readonly string[], gen = 7, head: readonly string[] = []) {
  const log = [
    `|gen|${String(gen)}`,
    '|player|p1|Alice|1|',
    '|player|p2|Bob|2|',
    ...head,
    '|start',
    '|switch|p1a: Fantasy Meadow|Heatran, M|100/100',
    '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
    '|turn|1',
    ...lines,
  ]
  return {
    id: `gen${String(gen)}ou-1`,
    format: `[Gen ${String(gen)}] OU`,
    formatid: `gen${String(gen)}ou`,
    players: ['Alice', 'Bob'],
    log: log.join('\n'),
    uploadtime: UPLOADED,
  }
}

const TRICK_ROOM = [
  '|move|p2a: Tyranitar|Trick Room|p2a: Tyranitar',
  '|-fieldstart|move: Trick Room|[of] p2a: Tyranitar',
  '|turn|2',
  '|move|p2a: Tyranitar|Trick Room|p2a: Tyranitar',
  '|-fieldstart|move: Trick Room|[of] p2a: Tyranitar',
]
const MAGMA_STORM = [
  '|move|p1a: Fantasy Meadow|Magma Storm|p2a: Tyranitar',
  '|-damage|p2a: Tyranitar|80/100',
  '|-activate|p2a: Tyranitar|move: Magma Storm|[of] p1a: Fantasy Meadow',
]
const TRICK_ROOM_KEY = '|-fieldstart| Trick Room'
const MAGMA_STORM_DETAIL = 'the game has no line for Magma Storm starting; our words show'

describe('the census of one replay', () => {
  // Scene: Bob's Tyranitar sets Trick Room twice, Alice's Heatran, nicknamed, traps it in Magma Storm.
  it('counts an unsupported line and a phrase fallback per row, with no name', () => {
    const census = censusOf(replayJson([...TRICK_ROOM, '|turn|3', ...MAGMA_STORM]))

    expect(census).toEqual({
      gen: 7,
      format: '[Gen 7] OU',
      date: '2026-11-28',
      lines: [
        { group: 'unsupported', key: TRICK_ROOM_KEY },
        { group: 'unsupported', key: TRICK_ROOM_KEY },
        { group: 'phrase', key: MAGMA_STORM_DETAIL },
      ],
    })
    for (const name of ['Alice', 'Bob', 'Fantasy', 'gen7ou-1']) {
      expect(JSON.stringify(census)).not.toContain(name)
    }
  })

  it.each([
    ['|-fieldend|move: Trick Room', '|-fieldend| Trick Room'],
    ['|-start|p1a: Fantasy Meadow|confusion|[fatigue]', '|-start| Confusion [fatigue]'],
    [
      '|-transform|p2a: Ditto|p1a: Fantasy Meadow|[from] ability: Imposter',
      '|-transform| [from] Imposter',
    ],
    ['|detailschange|p1a: Fantasy Meadow|Greninja-Ash, M', '|detailschange| Greninja-Ash'],
    ['|-activate|p2a: Ditto|move: Poltergeist|Leftovers', '|-activate| Poltergeist [item]'],
    ['|-clearboost|p1a: Fantasy Meadow', '|-clearboost|'],
    ['|-sidestart|p1: Alice|G-Max Steelsurge', '|-sidestart| G-Max Steelsurge'],
  ])('keys %s by its kind and the effect @pkmn names', (text, key) => {
    expect(lineKey(text)).toBe(key)
  })

  // Scene: a nickname or a player's name in a fallback's detail.
  it('masks names in a detail as whole words', () => {
    const detail = 'Fantasy Meadow and the ally disguised as it share one place'

    expect(maskNames(detail, ['Fantasy Meadow', 'a'])).toBe(
      '<name> and the ally disguised as it share one place',
    )
    expect(maskNames('Sir (Bob) and Bob', ['Bob', '(Bob)'])).toBe('Sir <name> and <name>')
    expect(maskNames('Jo-Jo/2 fell', ['Jo-Jo/2'])).toBe('<name> fell')
  })

  it.each([
    ['a triple', replayJson([], 7, ['|gametype|triples']), 'GameTypeRefusal', true],
    [
      'two alike in Team Preview',
      replayJson(
        [
          '|faint|p1a: Fantasy Meadow',
          '|switch|p1a: Fantasy Meadow|Heatran, M|100/100',
          '|faint|p1a: Fantasy Meadow',
        ],
        7,
        ['|poke|p1|Heatran, M|', '|poke|p1|Heatran, M|', '|poke|p2|Tyranitar, M|', '|teampreview'],
      ),
      'AlikeRefusal',
      true,
    ],
    ['a Pokémon that never came in', replayJson(['|faint|p2a: Zapdos']), 'ScriptError', false],
    ['a file that is no replay', { id: 'gen7ou-2' }, 'ReplayError', false],
  ])('names the refusal of %s by its class alone', (_, json, refused, byDesign) => {
    expect(censusOf(json)).toMatchObject({ refused, byDesign })
  })
})

/** A census entry of generation `gen` with `keys` unsupported, each once. */
const entry = (gen: number, ...keys: string[]): CensusReplay => ({
  gen,
  format: `[Gen ${String(gen)}] OU`,
  date: '2026-11-28',
  lines: keys.map((key) => ({ group: 'unsupported', key })),
})

describe('the table by line and generation', () => {
  // Scene: eleven Gen 7 replays, Trick Room twice in one; one Gen 8 replay with Trick Room once.
  const census = [
    entry(7, TRICK_ROOM_KEY, TRICK_ROOM_KEY, '|-clearboost|'),
    entry(7, '|-clearboost|'),
    ...Array.from({ length: 9 }, () => entry(7)),
    entry(8, TRICK_ROOM_KEY),
  ]

  it('counts replays and rows per generation, the highest share first, and marks the cut', () => {
    expect(censusRows(census)).toEqual([
      {
        group: 'unsupported',
        key: TRICK_ROOM_KEY,
        gens: [
          { gen: 7, replays: 1, rows: 2, above: false },
          { gen: 8, replays: 1, rows: 1, above: true },
        ],
      },
      {
        group: 'unsupported',
        key: '|-clearboost|',
        gens: [{ gen: 7, replays: 2, rows: 2, above: true }],
      },
    ])
  })

  it('prints the sample, the lines and the refusals as Markdown', () => {
    const refused: CensusReplay = { ...entry(8), refused: 'AlikeRefusal', byDesign: true }
    const lines = censusMarkdown([...census, refused]).split('\n')

    expect(lines).toContain(
      '| Gen 7 | 11 | [Gen 7] OU 11 | 2026-11-28 to 2026-11-28 | 1.1 | 11 | 0 | 0 |',
    )
    expect(lines).toContain(
      '| Gen 8 | 2 | [Gen 8] OU 2 | 2026-11-28 to 2026-11-28 | 0.2 | 1 | 1 | 0 |',
    )
    expect(lines).toContain(
      '| unsupported | `\\|-clearboost\\|` | 2 (18.2 %) | 2 | 0 (0 %) | 0 | Gen 7 |',
    )
    expect(lines).toContain(
      '| unsupported | `\\|-fieldstart\\| Trick Room` | 1 (9.1 %) | 2 | 1 (50 %) | 1 | Gen 8 |',
    )
    expect(lines).toContain('| Gen 8 | AlikeRefusal | yes | 1 |')
  })
})

describe('the folder', () => {
  it('reads every replay JSON in it', () => {
    const folder = 'test/fixtures/replays'
    const files = readdirSync(folder).filter((name) => name.endsWith('.json'))

    expect(replaysIn(folder)).toHaveLength(files.length)
  })
})
