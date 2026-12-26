// The dry spec of the module's live Random Battles (#258): the whole runs of scripts/wasm-live.ts
// without the module. It pins what each seed holds, and how the run judges a party that no Team
// Preview lists. It pins too that the runs of the other seeds play as they did.
import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { speciesOf } from '../src/gen3/tables/lookup'
import { DryGame, dryRun } from './wasm-live-dry.ts'
import { compareParty, type Member, type MonRead, type PartyNow } from './wasm-live-parties.ts'
import { arrivedIn, RandomJudge, streamScenes } from './wasm-live-random.ts'
import { checkScenes, report } from './wasm-live-report.ts'
import { setupOf } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'

const LIMIT = { timeout: 120_000 }

type Name = keyof typeof LIVE_SEEDS

const run = (name: Name) => dryRun(LIVE_SEEDS[name], undefined, setupOf(name))

const member = (species: string, more: Partial<Member> = {}): Member => ({
  speciesForme: species,
  level: 80,
  hp: 300,
  maxhp: 300,
  fainted: false,
  active: false,
  ...more,
})

/** A far Pokémon on the log's scale. */
const read = (species: string, values: Partial<MonRead> = {}): MonRead => ({
  species: speciesOf(species).number,
  hp: 100,
  maxHp: 100,
  status: 0,
  level: 80,
  ...values,
})

const FOES: PartyNow = {
  team: ['Gogoat'],
  filler: 'Gogoat',
  members: [member('Gogoat', { active: true }), member('Raikou'), member('Dachsbun')],
}

const far = (game: readonly MonRead[], more: Partial<PartyNow> = {}) =>
  compareParty('far', game, { ...FOES, ...more })

describe('a party that no Team Preview lists (#258)', () => {
  it('holds the filler, a whole copy of the first foe, in each slot not shown yet', () => {
    const found = far([read('Gogoat'), read('Gogoat'), read('Gogoat')])
    expect(found.differences).toEqual([])
    expect(found.compared).toBe(3)
  })

  it('fails by name on a foe that is in the game before the log showed it', () => {
    expect(far([read('Gogoat'), read('Raikou')]).differences).toEqual([
      'far slot 2: Raikou in the game before the log showed it',
    ])
  })

  it('fails on a filler that is not whole', () => {
    expect(far([read('Gogoat'), read('Gogoat', { hp: 40 })]).differences).toEqual([
      'far slot 2: the filler Gogoat is not whole',
    ])
  })

  it('leaves out a heal on the bench by the ability, and counts it', () => {
    const members = [member('Gogoat', { hp: 300, baseAbility: 'regenerator' as never })]
    const hurt = [read('Gogoat', { hp: 70 })]
    expect(far(hurt, { members, benchHeals: true })).toMatchObject({
      differences: [],
      benchHeals: 1,
      compared: 0,
    })
    const others = [
      { members, benchHeals: false },
      { members: [member('Gogoat', { baseAbility: 'sapsipper' as never })], benchHeals: true },
      { members: [{ ...members[0], active: true } as Member], benchHeals: true },
    ]
    for (const more of others) expect(far(hurt, more).differences).toHaveLength(1)
    // More than Regenerator's third is missing, so something else holds the game's HP down.
    const low = far([read('Gogoat', { hp: 10 })], { members, benchHeals: true })
    expect(low.differences).toEqual([
      'far slot 1 (Gogoat): HP 10 in the game, 100 in Showdown’s request',
    ])
  })

  it('names a wrong level, also in a slot whose numbers are left out', () => {
    const members = [member('Gogoat')]
    const wrong = [read('Gogoat', { level: 77 })]
    const told = 'far slot 1 (Gogoat): level 77 in the game, 80 in Showdown’s request'
    expect(far(wrong, { members }).differences).toEqual([told])
    const stale = new Set(['Gogoat'])
    expect(far(wrong, { members, stale }).differences).toEqual([told])
  })

  it('fails on a filler of another level', () => {
    expect(far([read('Gogoat'), read('Gogoat', { level: 77 })]).differences).toEqual([
      'far slot 2: the filler Gogoat is not whole',
    ])
  })

  it('takes a disguise’s level from the Pokémon it shows as (Illusion Level Mod)', () => {
    const judge = new RandomJudge({ side: { pokemon: [] } } as never)
    const pokemon = [
      member('Zoroark', { active: true, level: 84 }),
      member('Munkidori', { level: 79 }),
    ]
    const log = '|switch|p2a: Munkidori|Munkidori, L79|100/100\n'
    const party = judge.party('far', { side: { pokemon } } as never, log, ['Munkidori'])
    expect(party.members[0]).toMatchObject({ speciesForme: 'Munkidori', level: 79 })
  })

  it('leaves out the numbers in a slot that holds a disguise’s, until its Pokémon is in', () => {
    const hurt = [read('Gogoat', { hp: 40 })]
    const stale = new Set(['Gogoat'])
    const benched = { members: [member('Gogoat')], stale }
    expect(far(hurt, benched)).toMatchObject({ differences: [], stale: 1, compared: 0 })
    expect(far(hurt, { stale }).differences).toHaveLength(1)
  })

  it('takes the foes’ slots in the order the log showed them', () => {
    const log = [
      '|switch|p1a: Gogoat|Gogoat, L88, F|1/1',
      '|switch|p2a: Raikou|Raikou, L82|100/100',
      '|switch|p2a: Morpeko|Morpeko, L88, F|100/100',
      '|drag|p2a: Raikou|Raikou, L82|100/100',
      '|replace|p2a: Zoroark|Zoroark, L83, M',
    ].join('\n')
    expect(arrivedIn(log)).toEqual(['Raikou', 'Morpeko', 'Zoroark'])
  })

  it('counts a Pokémon of the player’s that the log shows late, and Zoroark’s faint', () => {
    const entry = (op: 'sendOut' | 'switchIn', slot: number) =>
      ({ op, side: 'near', slot, hp: 1, status: 'none' }) as const
    const scenes = streamScenes([
      { op: 'disguise', side: 'near', slot: 3 },
      entry('sendOut', 0),
      { op: 'choose' } as never,
      entry('switchIn', 1),
      entry('switchIn', 0),
      { op: 'faint', side: 'near' },
    ])
    expect(scenes).toMatchObject({ disguise: 1, lateMember: 1, faint: 1, foxFaint: 1 })
  })
})

describe('whole Random Battles played by keys (#258)', () => {
  it.each([
    { name: 'random-near', winner: 'p1', turns: 29, menus: 36 },
    { name: 'random-far', winner: 'p2', turns: 31, menus: 38 },
    { name: 'random-doubles-near', winner: 'p1', turns: 12, menus: 29 },
    { name: 'random-doubles-far', winner: 'p2', turns: 15, menus: 37 },
    { name: 'random-fox', winner: 'p1', turns: 27, menus: 30 },
    { name: 'random-foe-fox', winner: 'p1', turns: 27, menus: 30 },
  ] as const)('$name holds each of its scenes and $winner wins', LIMIT, (seed) => {
    const { result } = run(seed.name)
    expect(() => {
      checkScenes(seed.name, result.scenes)
    }).not.toThrow()
    const { winner, turns, menus } = result
    expect({ winner, turns, menus }).toEqual({
      winner: seed.winner,
      turns: seed.turns,
      menus: seed.menus,
    })
  })

  it('holds a foe’s first entry by MON, a Tera, a faint and a withdrawal', LIMIT, () => {
    expect(run('random-near').result.scenes).toEqual(PINNED.near)
  })

  it('plays the player’s Zoroark: a disguise, its end by a hit and a faint', LIMIT, () => {
    expect(run('random-fox').result.scenes).toEqual(PINNED.fox)
  })

  it('plays a foe’s Zoroark, and says what it left out for it', LIMIT, () => {
    const { result } = run('random-foe-fox')
    expect(result.scenes).toEqual(PINNED.foeFox)
    expect(report(result).join('\n')).toContain('a slot that holds a disguise’s numbers')
  })

  it('fails at the first menu where a foe not shown yet is in the game', LIMIT, () => {
    class Early extends DryGame {
      override mon(side: 'near' | 'far', slot: number) {
        const mon = super.mon(side, slot)
        const last = side === 'far' && slot === 5
        return last ? { ...mon, species: speciesOf('Blissey').number } : mon
      }
    }
    expect(() =>
      dryRun(
        LIVE_SEEDS['random-near'],
        (stream) => new Early(stream, true),
        setupOf('random-near'),
      ),
    ).toThrow('menu 1: far slot 6: Blissey in the game before the log showed it')
  })
})

const PICKS = { bag: 1, end: 1, mon: 5 }
const PINNED = {
  near: {
    ...PICKS,
    moves: 25,
    switches: 4,
    forced: 5,
    lateMember: 4,
    tera: 2,
    faint: 10,
    withdraw: 9,
  },
  fox: { ...PICKS, moves: 24, switches: 3, forced: 2, disguise: 2, disguiseEnded: 2, foxFaint: 1 },
  foeFox: { ...PICKS, moves: 20, switches: 7, forced: 1, revealed: 2, faint: 7 },
}

/** The runs of the seeds that were here before (#194, #231, #251, #252): the winner, the turns, the
 * menus and a hash of the near side's choices. */
describe('the runs of the other seeds', () => {
  it.each([
    ['near', 'p1', 34, 41, 'a320550faf2e'],
    ['far', 'p2', 24, 33, '8dcc831bca06'],
    ['revive', 'p1', 32, 42, '6d8a29b8b8ec'],
    ['doubles-near', 'p1', 21, 52, '4bcfb8770457'],
    ['doubles-far', 'p2', 17, 41, '23b5187c34a7'],
    ['vgc', 'p1', 11, 26, '0316bcddd8ef'],
    ['natdex-near', 'p1', 20, 23, '6561cdbecaef'],
    ['natdex-far', 'p2', 24, 30, '972e8091a6b1'],
    ['natdex-doubles-near', 'p1', 9, 23, '496a9ebc69a6'],
    ['natdex-doubles-far', 'p2', 11, 27, '6aadd8b132d7'],
    ['dynamax', 'p1', 10, 11, '158ee3919b9f'],
  ] as const)('%s plays as it did', LIMIT, (...[name, winner, turns, menus, hash]) => {
    const { result } = run(name)
    const chose = createHash('sha1').update(JSON.stringify(result.choices)).digest('hex')
    expect([result.winner, result.turns, result.menus]).toEqual([winner, turns, menus])
    expect(chose.slice(0, 12)).toBe(hash)
  })
})
