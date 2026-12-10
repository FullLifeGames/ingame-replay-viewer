import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS as NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { entryConstant } from '../src/gen5/entry-field.ts'
import { NICKNAME, nameRoom } from '../src/gen5/pkm-members.ts'
import { newerOf } from './gen5-newer-count.ts'
import { newerMarkdown } from './gen5-newer-table.ts'

// The count of newer content in Gen 6 to 9 logs (#169): each replay's species, moves, abilities
// and items that @pkmn's Gen 5 data lacks, the mechanics Black 2 has no look for, and the newer
// species' names past the nickname room. The logs are invented, the numbers REPLAY_NUMBERS'.

/** 28 November 2026, 12:00 UTC, in seconds as Showdown's `uploadtime`. */
const UPLOADED = Date.UTC(2026, 10, 28, 12) / 1000

/** A replay JSON of generation `gen` with the given id, its log `lines` after the players. */
function replayJson(id: string, gen: number, lines: readonly string[]) {
  const head = [`|gen|${String(gen)}`, `|tier|[Gen ${String(gen)}] OU`]
  const players = ['|player|p1|☆Alice|1|', '|player|p2|Bob|2|']
  return {
    id,
    format: `[Gen ${String(gen)}] OU`,
    formatid: `gen${String(gen)}ou`,
    players: ['☆Alice', 'Bob'],
    log: [...head, ...players, ...lines].join('\n'),
    uploadtime: UPLOADED,
  }
}

/** Team Preview with `near` and `far`, each side's size, and the start. */
const preview = (near: readonly string[], far: readonly string[]) => [
  ...near.map((species) => `|poke|p1|${species}|`),
  ...far.map((species) => `|poke|p2|${species}|`),
  '|teampreview',
  `|teamsize|p1|${String(near.length)}`,
  `|teamsize|p2|${String(far.length)}`,
  '|start',
]

/** Garchomp meets Tyranitar with no Team Preview, then `lines`. */
const plain = (lines: readonly string[]) => [
  '|teamsize|p1|6',
  '|teamsize|p2|6',
  '|start',
  '|switch|p1a: Garchomp|Garchomp, F|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|turn|1',
  ...lines,
]

// Kingambit and Garchomp against Landorus-Therian and Ting-Lu, who stays in the back.
const GEN9 = replayJson('gen9ou-1', 9, [
  ...preview(['Kingambit, M', 'Garchomp, F'], ['Landorus-Therian, M', 'Ting-Lu']),
  '|switch|p1a: Kingambit|Kingambit, M|100/100',
  '|switch|p2a: Landorus|Landorus-Therian, M|100/100',
  '|-ability|p2a: Landorus|Intimidate|boost',
  '|-unboost|p1a: Kingambit|atk|1',
  '|-ability|p1a: Kingambit|Supreme Overlord',
  '|turn|1',
  '|-terastallize|p1a: Kingambit|Dark',
  '|move|p1a: Kingambit|Kowtow Cleave|p2a: Landorus',
  '|-damage|p2a: Landorus|60/100',
  '|move|p2a: Landorus|Earthquake|p1a: Kingambit',
  '|-damage|p1a: Kingambit|50/100',
  '|turn|2',
  '|move|p1a: Kingambit|Knock Off|p2a: Landorus',
  '|-damage|p2a: Landorus|20/100',
  '|-enditem|p2a: Landorus|Heavy-Duty Boots|[from] move: Knock Off|[of] p1a: Kingambit',
  '|move|p2a: Landorus|U-turn|p1a: Kingambit',
  '|-damage|p1a: Kingambit|40/100|[from] ability: Rough Skin|[of] p2a: Landorus',
  '|turn|3',
])

// Garchomp and Tyranitar in a Gen 6 battle with Gen 5 moves, items and abilities alone.
const GEN6 = replayJson(
  'gen6ou-2',
  6,
  plain([
    '|-weather|Sandstorm|[from] ability: Sand Stream|[of] p2a: Tyranitar',
    '|move|p1a: Garchomp|Earthquake|p2a: Tyranitar',
    '|-supereffective|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|30/100',
    '|move|p2a: Tyranitar|Crunch|p1a: Garchomp',
    '|-damage|p1a: Garchomp|60/100',
    '|-heal|p2a: Tyranitar|36/100|[from] item: Leftovers',
    '|turn|2',
  ]),
)

// Garchomp Dynamaxes and uses Max Quake.
const GEN8 = replayJson(
  'gen8ou-3',
  8,
  plain([
    '|-start|p1a: Garchomp|Dynamax',
    '|move|p1a: Garchomp|Max Quake|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|10/100',
    '|turn|2',
  ]),
)

// Garchomp Mega Evolves, then gathers its Z-Power for Tectonic Rage.
const GEN7 = replayJson(
  'gen7ou-4',
  7,
  plain([
    '|detailschange|p1a: Garchomp|Garchomp-Mega, F',
    '|-mega|p1a: Garchomp|Garchomp|Garchompite',
    '|move|p1a: Garchomp|Earthquake|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|50/100',
    '|turn|2',
    '|-zpower|p1a: Garchomp',
    '|move|p1a: Garchomp|Tectonic Rage|p2a: Tyranitar|[zeffect]',
    '|-damage|p2a: Tyranitar|0 fnt',
    '|faint|p2a: Tyranitar',
  ]),
)

// An open team sheet of Garchomp with Gen 9's Booster Energy and Tera Blast, never used.
const SHEET = replayJson('gen9ou-7', 9, [
  '|poke|p1|Garchomp, F|',
  '|poke|p2|Tyranitar, M|',
  '|teampreview',
  '|showteam|p1|Garchomp||BoosterEnergy|RoughSkin|Earthquake,TeraBlast|Jolly||F|||100|',
  '|teamsize|p1|1',
  '|teamsize|p2|1',
  '|start',
  '|switch|p1a: Garchomp|Garchomp, F|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|turn|1',
])

// Effects alone name the newer item and ability; Tyranitar Dynamaxes with no Max Move.
const EFFECTS = replayJson(
  'gen8ou-8',
  8,
  plain([
    '|-activate|p1a: Garchomp|item: Booster Energy',
    '|move|p2a: Tyranitar|Earthquake|p1a: Garchomp',
    '|-immune|p1a: Garchomp|[from] ability: Earth Eater',
    '|-damage|p2a: Tyranitar|80/100|[from] item: Rocky Helmet|[of] p1a: Garchomp',
    '|turn|2',
    '|-start|p2a: Tyranitar|Dynamax',
  ]),
)

// Urshifu-Rapid-Strike under its default name, Ting-Lu under a long nickname, and
// Ogerpon-Wellspring in the back, never sent in.
const SHOWN = replayJson('gen9ou-9', 9, [
  ...preview(['Urshifu-Rapid-Strike, M', 'Ogerpon-Wellspring, F'], ['Ting-Lu']),
  '|switch|p1a: Urshifu|Urshifu-Rapid-Strike, M|100/100',
  '|switch|p2a: Vessel of Ruin|Ting-Lu|100/100',
  '|turn|1',
])

const NONE = { species: [], move: [], ability: [], item: [] }

describe('the newer content of one replay', () => {
  it('finds one newer name per kind and Terastallization, and leaves the replay uncovered', () => {
    expect(newerOf(GEN9, NUMBERS)).toEqual({
      id: 'gen9ou-1',
      format: 'gen9ou',
      date: '2026-11-28',
      covered: false,
      newer: {
        species: ['Kingambit', 'Ting-Lu'],
        move: ['Kowtow Cleave'],
        ability: ['Supreme Overlord'],
        item: ['Heavy-Duty Boots'],
      },
      mechanics: ['tera'],
      pastRoom: ['Kingambit'],
    })
  })

  it('counts a preview member that never comes in, and a newer name past the room once', () => {
    const room = nameRoom(NUMBERS.pkm, NICKNAME).room - 1
    expect('Ting-Lu'.length).toBeLessThanOrEqual(room)
    expect('Kingambit'.length).toBeGreaterThan(room)
    expect(newerOf(GEN9, NUMBERS)).toMatchObject({
      newer: { species: ['Kingambit', 'Ting-Lu'] },
      pastRoom: ['Kingambit'],
    })
  })

  it('measures the room on the name the game shows, and names the species', () => {
    const room = nameRoom(NUMBERS.pkm, NICKNAME).room - 1
    expect('Urshifu-Rapid-Strike'.length).toBeGreaterThan(room)
    expect('Urshifu'.length).toBeLessThanOrEqual(room)
    expect('Ogerpon-Wellspring'.length).toBeGreaterThan(room)
    expect('Ogerpon'.length).toBeLessThanOrEqual(room)
    expect('Ting-Lu'.length).toBeLessThanOrEqual(room)
    expect('Vessel of Ruin'.length).toBeGreaterThan(room)
    expect(newerOf(SHOWN, NUMBERS)).toMatchObject({
      newer: { species: ['Ogerpon-Wellspring', 'Ting-Lu', 'Urshifu-Rapid-Strike'] },
      pastRoom: ['Ting-Lu'],
    })
  })

  it('covers a Gen 6 log of Gen 5 content alone', () => {
    expect(newerOf(GEN6, NUMBERS)).toEqual({
      id: 'gen6ou-2',
      format: 'gen6ou',
      date: '2026-11-28',
      covered: true,
      newer: NONE,
      mechanics: [],
      pastRoom: [],
    })
  })

  it('counts a Max Move under Dynamax and not as a move', () => {
    expect(newerOf(GEN8, NUMBERS)).toMatchObject({
      covered: false,
      newer: NONE,
      mechanics: ['dynamax'],
    })
  })

  it('counts a Z-Move under Z and the Mega Stone as an item beside the Mega', () => {
    expect(newerOf(GEN7, NUMBERS)).toMatchObject({
      covered: false,
      newer: { ...NONE, item: ['Garchompite'] },
      mechanics: ['mega', 'z'],
    })
  })

  it("reads an open team sheet's moves and item", () => {
    expect(newerOf(SHEET, NUMBERS)).toMatchObject({
      covered: false,
      newer: { ...NONE, move: ['Tera Blast'], item: ['Booster Energy'] },
      mechanics: [],
    })
  })

  it("reads an effect's newer item and ability, and a Dynamax with no Max Move", () => {
    expect(newerOf(EFFECTS, NUMBERS)).toMatchObject({
      newer: { ...NONE, ability: ['Earth Eater'], item: ['Booster Energy'] },
      mechanics: ['dynamax'],
    })
  })

  it('names a file that does not build, its players masked', () => {
    expect(newerOf({ id: 'gen9ou-5' }, NUMBERS)).toMatchObject({
      id: 'gen9ou-5',
      date: 'unknown',
      refused: expect.stringContaining('replay JSON lacks') as unknown,
    })
    const lines = ['|teamsize|p1|6', '|teamsize|p2|6', '|start', '|move|p1a: ☆Alice|Tackle|']
    expect(newerOf(replayJson('gen9ou-6', 9, lines), NUMBERS)).toEqual({
      id: 'gen9ou-6',
      format: 'gen9ou',
      date: '2026-11-28',
      refused: 'line 8: the client cannot follow "|move|p1a: <player>|Tackle|"',
    })
  })
})

describe('the table of newer content', () => {
  const counts = [GEN9, GEN6, GEN8, GEN7, { id: 'gen9ou-5' }].map((json) => newerOf(json, NUMBERS))
  const markdown = newerMarkdown(counts)
  const lines = markdown.split('\n')

  it('gives the covered share, a row per replay and each kind by its replays', () => {
    expect(lines).toContain(
      '5 replays: 1 covered by Gen 5 content alone (20 %), 3 not covered, 1 does not build.',
    )
    expect(lines).toContain('| gen9ou-1 | gen9ou | 2026-11-28 | no | 2 | 1 | 1 | 1 | tera | 1 |')
    expect(lines).toContain('| gen6ou-2 | gen6ou | 2026-11-28 | yes | 0 | 0 | 0 | 0 | none | 0 |')
    expect(lines).toContain('| gen7ou-4 | gen7ou | 2026-11-28 | no | 0 | 0 | 0 | 1 | mega, z | 0 |')
    expect(lines).toContain('| Kingambit | 1 |')
    expect(lines).toContain('| Kowtow Cleave | 1 |')
    expect(lines).toContain('| Garchompite | 1 |')
    expect(lines).toContain('| dynamax | 1 |')
    expect(lines).toContain(
      '| gen9ou-5 | replay JSON lacks "format", "formatid", "players", "log" or holds the wrong type there |',
    )
  })

  it('names no value of the numbers', () => {
    const room = nameRoom(NUMBERS.pkm, NICKNAME).room
    const terminator = entryConstant(NUMBERS.entry, 'CHAR_EOM')
    const numbers = (markdown.replace(/gen\d+ou(-\d+)?|Gen 5/g, '').match(/\d+/g) ?? []).map(Number)
    expect(numbers).not.toContain(room)
    expect(numbers).not.toContain(room - 1)
    expect(numbers).not.toContain(terminator)
  })
})
