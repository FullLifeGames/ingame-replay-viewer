import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { readReplay } from './replay'
import { DOUBLES_REPLAYS } from './testing'

const DIR = '../../test/fixtures/replays/'

const files = import.meta.glob('../../test/fixtures/replays/*.json', {
  eager: true,
  import: 'default',
})

const replays = Object.entries(files).map(([path, json]) => ({
  file: path.slice(DIR.length, -'.json'.length),
  replay: readReplay(json),
}))

// The scenes issue #2 asks the test replays to cover, as battle log line kinds.
const COVERED_KINDS = [
  ['switches', 'switch'],
  ['forced switches', 'drag'],
  ['faints', 'faint'],
  ['status', '-status'],
  ['stat raises', '-boost'],
  ['stat drops', '-unboost'],
  ['weather', '-weather'],
  ['entry hazards', '-sidestart'],
  ['a critical hit', '-crit'],
  ['a miss', '-miss'],
  ['a multi-hit move', '-hitcount'],
  ['Mega Evolution', '-mega'],
  ['Z-Moves', '-zpower'],
  ['a Z-Move through Protect', '-zbroken'],
  ['terrains', '-fieldstart'],
  ['the end of a terrain', '-fieldend'],
] as const

function kindOf(line: string): string | undefined {
  return line.startsWith('|') ? line.split('|')[1] : undefined
}

const lines = replays.flatMap(({ replay }) => replay.log.split('\n'))

const kinds = new Set(lines.map(kindOf))

/** Whether `line` is a `kind` line of the effect Dynamax: `|-start|p1a: Cradily|Dynamax|`. */
const dynamaxLine = (kind: '-start' | '-end') => (line: string) =>
  kindOf(line) === kind && line.split('|')[3] === 'Dynamax'

/** Whether `line` is a move line of a move @pkmn marks as a Max Move: `|move|…|Max Quake|…`. */
function usesMaxMove(line: string): boolean {
  const [, kind, , move] = line.split('|')
  return kind === 'move' && move !== undefined && Boolean(Dex.moves.get(move).isMax)
}

/**
 * The Gen 8 scenes issue #135 asks the test replays to cover, by line content, since a Dynamax's
 * start and end are `-start` and `-end` lines of the effect Dynamax and a Max Move's line is a
 * `move` line.
 */
const DYNAMAX_SCENES = [
  ["a Dynamax's start", dynamaxLine('-start')],
  ["a Dynamax's end", dynamaxLine('-end')],
  ['a Max Move', usesMaxMove],
] as const

/**
 * The ids a test replay may have: a Gen 1 to 9 OU battle or random battle, from a Smogon
 * tournament (`smogtours-`) or the ladder. The group is the format the id names.
 */
const TEST_REPLAY_ID = /^(?:smogtours-)?(gen[1-9](?:ou|randombattle))-\d+$/

/** The format an id names: `gen1ou` for `smogtours-gen1ou-995161`. */
const formatOf = (id: string) => TEST_REPLAY_ID.exec(id)?.[1]

describe('the test replays', () => {
  // Five Gen 3 replays from Smogon tournaments (#2), a Gen 3 ladder replay with a multi-hit move
  // (#15), one Gen 1 and one Gen 2 replay from Smogon tournaments (#60), a Gen 3 and a Gen 2
  // ladder replay with Curse and, the Gen 3 one, Solar Beam in sun (#65), and a Gen 3 random
  // battle from the ladder with Shuckle's Wrap, a partial trap that runs for several turns (#71),
  // and two Gen 4 OU replays with Stealth Rock, one from a Smogon tournament with exact HP and one
  // from the ladder with HP in percent (#86), and two Gen 5 OU replays that open with Team
  // Preview, one from a Smogon tournament and one from the ladder (#87), and two Gen 9 OU replays
  // with Terastallization, one from a Smogon tournament with Ivy Cudgel's looks and one from the
  // ladder with snow (#88), and two Gen 9 random battles from the ladder in which Zoroark's
  // Illusion ends, once on a hit it survives and once on a knock-out (#98), and two Gen 6 OU
  // replays with a Mega Evolution on each side, one from a Smogon tournament with Trace after Mega
  // Alakazam's and one from the ladder with Drought's sun after Mega Charizard Y's (#125), and two
  // Gen 7 OU replays with Z-Moves, one from a Smogon tournament with Z-Celebrate and one from the
  // ladder with a Z-Move through Protect (#131), and a third Gen 7 OU replay from the ladder with
  // Focus Sash, Mold Breaker and Intimidate (#134), and two Gen 8 OU replays from the ladder, one a
  // tournament battle there with Grassy Surge and Eject Button and one with Urshifu's Surging
  // Strikes and Dragon Darts, and a Gen 8 random battle from the ladder in which two Pokémon
  // Dynamax, one with a sandstorm from Max Rockfall and one with sun from Max Flare (#135), and a
  // third Gen 5 OU replay from a Smogon tournament in which Kyurem-Black's Teravolt shows as it
  // comes in (#162), and a Gen 5 random battle from the ladder whose log carries both sides' real
  // HP (#221).
  it('are thirteen tournament replays and sixteen from the ladder', () => {
    expect(replays.filter(({ file }) => file.startsWith('smogtours-'))).toHaveLength(13)
    expect(replays).toHaveLength(29)
  })

  it('hold seven Gen 3 OU, three each of Gen 5 and 7 OU, one Gen 1, two each of Gen 2, 4, 6, 8 and 9 OU, and five random battles', () => {
    const formats = replays.map(({ file }) => formatOf(file))
    expect(formats.filter((format) => format === 'gen3ou')).toHaveLength(7)
    expect(formats.filter((format) => format === 'gen3randombattle')).toHaveLength(1)
    expect(formats.filter((format) => format === 'gen1ou')).toHaveLength(1)
    expect(formats.filter((format) => format === 'gen2ou')).toHaveLength(2)
    expect(formats.filter((format) => format === 'gen4ou')).toHaveLength(2)
    expect(formats.filter((format) => format === 'gen5ou')).toHaveLength(3)
    expect(formats.filter((format) => format === 'gen5randombattle')).toHaveLength(1)
    expect(formats.filter((format) => format === 'gen6ou')).toHaveLength(2)
    expect(formats.filter((format) => format === 'gen7ou')).toHaveLength(3)
    expect(formats.filter((format) => format === 'gen8ou')).toHaveLength(2)
    expect(formats.filter((format) => format === 'gen8randombattle')).toHaveLength(1)
    expect(formats.filter((format) => format === 'gen9ou')).toHaveLength(2)
    expect(formats.filter((format) => format === 'gen9randombattle')).toHaveLength(2)
  })

  it.each(replays)(
    '$file is a saved Gen 1 to 9 singles replay, OU or random',
    ({ file, replay }) => {
      expect(replay.id).toBe(file)
      expect(replay.id).toMatch(TEST_REPLAY_ID)
      expect(replay.formatid).toBe(formatOf(file))
      expect(replay.log.split('\n')).toContain('|gametype|singles')
    },
  )

  it.each(COVERED_KINDS)('cover %s (|%s|)', (_scene, kind) => {
    expect(kinds).toContain(kind)
  })

  it.each(DYNAMAX_SCENES)('cover %s', (_scene, holds) => {
    expect(lines.some(holds)).toBe(true)
  })
})

describe('formatOf', () => {
  it.each([
    ['smogtours-gen1ou-995161', 'gen1ou'],
    ['gen3ou-2717564545', 'gen3ou'],
    ['gen3randombattle-2717609379', 'gen3randombattle'],
    ['smogtours-gen4ou-690421', 'gen4ou'],
    ['smogtours-gen5ou-862240', 'gen5ou'],
    ['gen5randombattle-2732505880', 'gen5randombattle'],
    ['smogtours-gen6ou-995596', 'gen6ou'],
    ['gen6ou-2719620803', 'gen6ou'],
    ['smogtours-gen7ou-996209', 'gen7ou'],
    ['gen7ou-2720097353', 'gen7ou'],
    ['gen7ou-2721145220', 'gen7ou'],
    ['gen8ou-2720868989', 'gen8ou'],
    ['gen8ou-2719665436', 'gen8ou'],
    ['gen8randombattle-2720945002', 'gen8randombattle'],
    ['smogtours-gen9ou-886489', 'gen9ou'],
    ['gen9ou-2719598518', 'gen9ou'],
    ['gen9randombattle-2719775756', 'gen9randombattle'],
  ])('reads the format of %s as %s', (id, format) => {
    expect(formatOf(id)).toBe(format)
  })

  it.each(['gen10ou-1', 'gen3uu-1', 'gen3randomdoublesbattle-1', 'gen3ou', 'replay-gen3ou-1'])(
    'refuses %s, which names no test-replay format',
    (id) => {
      expect(formatOf(id)).toBeUndefined()
    },
  )
})

/** The doubles replays by id: VGC battles of Gen 5, Gen 7 and Gen 9, and one of Champions. */
const DOUBLES_IDS = [
  'gen5vgc2013-2715845058',
  'gen7vgc2019ultraseries-1056095123',
  'gen9championsvgc2026regmcbo3-2724414270',
  'gen9vgc2026regf-2630713962',
  'gen9vgc2026regi-2630412269',
] as const

type Scene = readonly [string, RegExp]

// The scenes issue #157 needs of each doubles replay, as a pattern of one or more log lines. Between
// a turn's first line and its first move, a switch is a switch by choice.
const DOUBLES_SCENES: readonly Scene[] = [
  ['a double', /^\|gametype\|doubles$/m],
  ['a spread move over two Pokémon', /^\|move\|.*\|\[spread\] p\d[ab],p\d[ab]$/m],
  ['a switch by choice', /^\|turn\|\d+\n(?:(?!\|move\||\|upkeep).*\n)*\|switch\|/m],
  ['the end', /^\|win\|/m],
]

const AT_AN_ALLY: Scene = ['a move at an ally', /^\|move\|(?:(p\d)a: .*\|\1b: |(p\d)b: .*\|\2a: )/m]
const SHEETS: Scene = ['an open team sheet of each side', /^\|showteam\|p1\|.*\n\|showteam\|p2\|/m]

// The scenes of one replay each: #157's move at an ally, and #168's open team sheets, a gimmick of
// a Pokémon at the right and Champions' tier 2 effectiveness.
const OWN_SCENES: Readonly<Record<(typeof DOUBLES_IDS)[number], readonly Scene[]>> = {
  'gen5vgc2013-2715845058': [AT_AN_ALLY],
  'gen7vgc2019ultraseries-1056095123': [
    ['heavy rain', /^\|-weather\|PrimordialSea\|\[from\]/m],
    ['harsh sunlight', /^\|-weather\|DesolateLand\|\[from\]/m],
    ['strong winds', /^\|-weather\|DeltaStream\|\[from\]/m],
    ['a move a primal weather stops', /^\|-fail\|.*\[from\] Desolate Land/m],
    ['the end of a primal weather', /^\|-weather\|none\n\|switch\|/m],
  ],
  'gen9championsvgc2026regmcbo3-2724414270': [
    SHEETS,
    ['a Mega Evolution at a right position', /^\|-mega\|p\db: /m],
    ['a hit of effectiveness tier 2', /^\|-(?:supereffective|resisted)\|[^|\n]*\|2$/m],
  ],
  'gen9vgc2026regf-2630713962': [AT_AN_ALLY],
  'gen9vgc2026regi-2630412269': [
    SHEETS,
    ['a Terastallization at a right position', /^\|-terastallize\|p\db: /m],
  ],
}

// Each is four of six at Team Preview. The Gen 7 one holds the three primal weathers (#227). The
// Gen 5 one holds HP in 48ths, hail against rain and spread moves that hit one Pokémon or none; the
// Gen 9 Reg F one holds Terastallization on both sides and Red Card's drag. The Reg I one and the
// Champions one show both open team sheets, and a Pokémon at the right Terastallizes in the first
// and Mega Evolves in the second (#168). They stand in a folder of their own, because the Gen 5
// page does not offer them.
describe('the doubles replays', () => {
  it('are VGC battles of Gen 5, 7 and 9 and one of Champions', () => {
    expect(DOUBLES_REPLAYS.map(({ id }) => id)).toEqual(DOUBLES_IDS)
  })

  describe.each(DOUBLES_IDS)('%s', (id) => {
    it.each([...DOUBLES_SCENES, ...OWN_SCENES[id]])('covers %s', (_scene, pattern) => {
      expect(DOUBLES_REPLAYS.find((replay) => replay.id === id)?.log).toMatch(pattern)
    })
  })
})
