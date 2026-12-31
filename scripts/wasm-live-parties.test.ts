import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../src/gen3/live-sim-testing'
import { speciesOf } from '../src/gen3/tables/lookup'
import statuses from '../src/gen3/tables/statuses.json'
import { GEN9_TEAM_A, GEN9_TEAM_B } from './live-teams-gen9.ts'
import {
  compareParty,
  farHp,
  hiddenIn,
  type Member,
  type MonRead,
  partyOf,
  STATUS_BITS,
} from './wasm-live-parties.ts'

const TEAM = ['Great Tusk', 'Gholdengo', 'Dragonite']

type Health = Partial<Pick<Member, 'hp' | 'maxhp' | 'status' | 'fainted'>>

const member = (species: string, health: Health = {}): Member => ({
  speciesForme: species,
  level: 100,
  hp: 300,
  maxhp: 300,
  fainted: false,
  ...health,
})

const read = (species: string, values: Partial<MonRead> = {}): MonRead => ({
  species: speciesOf(species).number,
  hp: 300,
  maxHp: 300,
  status: 0,
  level: 100,
  ...values,
})

const EMPTY: MonRead = { species: 0, hp: 0, maxHp: 0, status: 0, level: 0 }
const GAME = [...TEAM.map((name) => read(name)), EMPTY, EMPTY, EMPTY]
/** The request moves the Pokémon on the field to the front. */
const MEMBERS = [member('Dragonite'), member('Gholdengo'), member('Great Tusk')]

const differences = (game: readonly MonRead[], members = MEMBERS) =>
  compareParty('near', game, { team: TEAM, members }).differences

describe('the check of a party against Showdown’s request (#194)', () => {
  it('finds each Pokémon of the team whatever its place in the request', () => {
    expect(compareParty('near', GAME, { team: TEAM, members: MEMBERS })).toEqual({
      differences: [],
      compared: 3,
      faintedStatuses: 0,
    })
  })

  it('names a wrong HP, a wrong maximum and a wrong status', () => {
    expect(differences([read('Great Tusk', { hp: 299 }), ...GAME.slice(1)])).toEqual([
      'near slot 1 (Great Tusk): HP 299 in the game, 300 in Showdown’s request',
    ])
    expect(differences([read('Great Tusk', { maxHp: 100 }), ...GAME.slice(1)])).toEqual([
      'near slot 1 (Great Tusk): max HP 100 in the game, 300 in Showdown’s request',
    ])
    const burnt = [member('Great Tusk', { status: 'brn' }), ...MEMBERS.slice(0, 2)]
    expect(differences(GAME, burnt)).toEqual([
      'near slot 1 (Great Tusk): status none in the game, brn in Showdown’s request',
    ])
    const paralysed = [read('Great Tusk', { status: statuses.STATUS1_PARALYSIS }), ...GAME.slice(1)]
    expect(differences(paralysed, burnt)).toEqual([
      'near slot 1 (Great Tusk): status par in the game, brn in Showdown’s request',
    ])
  })

  it('names a wrong level', () => {
    expect(differences([read('Great Tusk', { level: 50 }), ...GAME.slice(1)])).toEqual([
      'near slot 1 (Great Tusk): level 50 in the game, 100 in Showdown’s request',
    ])
  })

  it('names a Pokémon at another slot than the team’s order gives it', () => {
    const [first = EMPTY, second = EMPTY, ...rest] = GAME
    expect(differences([second, first, ...rest])).toEqual([
      'near slot 1 (Great Tusk): another species in the game',
      'near slot 2 (Gholdengo): another species in the game',
    ])
  })

  it('names a Pokémon the request lacks, and one the game holds beyond the team', () => {
    expect(differences(GAME, MEMBERS.slice(1))).toEqual([
      'near slot 3 (Dragonite): not in Showdown’s request',
    ])
    expect(differences([...GAME.slice(0, 3), read('Corviknight'), EMPTY, EMPTY])).toEqual([
      'near slot 4: a Pokémon in the game, none in the team',
    ])
  })

  it('names a status word that stands for no status, and reads sleep at any turn count', () => {
    const both = statuses.STATUS1_BURN + statuses.STATUS1_PARALYSIS
    expect(differences([read('Great Tusk', { status: both }), ...GAME.slice(1)])).toEqual([
      'near slot 1 (Great Tusk): a status word of no status in the game, none in Showdown’s request',
    ])
    const asleep = [member('Great Tusk', { status: 'slp' }), ...MEMBERS.slice(0, 2)]
    for (const status of [1, 3, statuses.STATUS1_SLEEP]) {
      expect(differences([read('Great Tusk', { status }), ...GAME.slice(1)], asleep)).toEqual([])
    }
  })

  it('leaves the status of a fainted Pokémon out and counts it', () => {
    const fallen = [member('Great Tusk', { hp: 0, fainted: true }), ...MEMBERS.slice(0, 2)]
    const game = [read('Great Tusk', { hp: 0, status: statuses.STATUS1_BURN }), ...GAME.slice(1)]
    expect(compareParty('near', game, { team: TEAM, members: fallen })).toEqual({
      differences: [],
      compared: 3,
      faintedStatuses: 1,
    })
  })

  // Scene: a fainted Charizard that Mega Evolved; Showdown's request gives its base form back, and
  // the game's party keeps a foe's Mega (#252), whose set the log gives.
  it('takes another form only of a fainted Pokémon that Mega Evolved or burst', () => {
    const team = ['Charizard', ...TEAM.slice(1)]
    const gone = [member('Charizard', { hp: 0, fainted: true }), ...MEMBERS.slice(0, 2)]
    const mega = [read('Charizard-Mega-X', { hp: 0 }), ...GAME.slice(1)]
    const compared = (changed?: ReadonlySet<string>) =>
      compareParty('near', mega, { team, members: gone, ...(changed && { changed }) }).differences
    expect(compared(new Set(['Charizard']))).toEqual([])
    expect(compared()).toEqual(['near slot 1 (Charizard): another species in the game'])
  })

  // Scene: the game holds the Gigantamax form from the Dynamax's start to its end, and the request
  // names the Pokémon as ever (#259).
  it('holds the Gigantamax form while the log says its Gigantamax is on, and then alone', () => {
    const sets = [{ species: 'Gengar' }]
    const members = [member('Gengar')]
    const request = { side: { pokemon: members } } as unknown as Parameters<typeof partyOf>[2]
    const start = ['|switch|p1a: Spook|Gengar, L78, F|300/300', '|-start|p1a: Spook|Dynamax|Gmax']
    const off = (lines: readonly string[], species: string) =>
      compareParty('near', [read(species)], partyOf('near', sets, request, lines.join('\n')))
        .differences.length
    const both = (lines: readonly string[]) => [off(lines, 'Gengar-Gmax'), off(lines, 'Gengar')]

    expect(both(start)).toEqual([0, 1])
    expect(both(start.slice(0, 1))).toEqual([1, 0])
    for (const end of ['|-end|p1a: Spook|Dynamax', '|faint|p1a: Spook']) {
      expect(both([...start, end])).toEqual([1, 0])
    }
    expect(both([start[0] ?? '', '|-start|p1a: Spook|Dynamax|'])).toEqual([1, 0])
  })

  // The game's numbers are the pinned header's constants, written out (#259).
  it.each([
    ['Urshifu-Rapid-Strike', 'SPECIES_URSHIFU_RAPID_STRIKE_GMAX', 1522],
    ['Toxtricity-Low-Key', 'SPECIES_TOXTRICITY_LOW_KEY_GMAX', 1514],
    ['Toxtricity', 'SPECIES_TOXTRICITY_AMPED_GMAX', 1513],
  ])('wants of a Gigantamaxed %s the form %s', (species, _, number) => {
    const members = [member(species)]
    const request = { side: { pokemon: members } } as unknown as Parameters<typeof partyOf>[2]
    const lines = [`|switch|p1a: Big|${species}, L80|300/300`, '|-start|p1a: Big|Dynamax|Gmax']
    const party = partyOf('near', [{ species }], request, lines.join('\n'))
    const game = [{ ...read(species), species: number }]
    expect(compareParty('near', game, party).differences).toEqual([])
  })

  // The page turns the player's own back at the faint (#271).
  it('reads from the log which foes Mega Evolved or burst', () => {
    const log = [
      '|-mega|p1a: Zard|Charizard|Charizardite X',
      '|-burst|p2b: Crma|Necrozma-Dusk-Mane|Ultranecrozium Z',
    ].join('\n')
    const changed = (side: 'near' | 'far') => partyOf(side, [], undefined, log).changed
    expect([changed('near'), changed('far')]).toEqual([undefined, new Set(['Necrozma'])])
  })

  // Scene: Showdown's request doubles the HP of a Dynamaxed Pokémon, and so does the game (#258).
  it('compares the doubled numbers of a Dynamaxed Pokémon as they are', () => {
    const big = [member('Great Tusk', { hp: 411, maxhp: 600 }), ...MEMBERS.slice(0, 2)]
    const party = { team: TEAM, members: big }
    const game = [read('Great Tusk', { hp: 411, maxHp: 600 }), ...GAME.slice(1)]
    expect(compareParty('near', game, party).differences).toEqual([])
    expect(compareParty('near', GAME, party).differences).toEqual([
      'near slot 1 (Great Tusk): HP 300 in the game, 411 in Showdown’s request',
      'near slot 1 (Great Tusk): max HP 300 in the game, 600 in Showdown’s request',
    ])
  })

  it('compares the far side on the log’s scale: rounded up, 99 at most below full HP', () => {
    expect([300, 299, 297, 150, 1, 0].map((hp) => farHp({ hp, maxhp: 300 }))).toEqual([
      100, 99, 99, 50, 1, 0,
    ])
    const hurt = [member('Great Tusk', { hp: 299 }), ...MEMBERS.slice(0, 2)]
    const far = (hp: number) => [
      read('Great Tusk', { hp, maxHp: 100 }),
      ...TEAM.slice(1).map((name) => read(name, { hp: 100, maxHp: 100 })),
      ...[EMPTY, EMPTY, EMPTY],
    ]
    const compared = (hp: number) =>
      compareParty('far', far(hp), { team: TEAM, members: hurt }).differences
    expect(compared(99)).toEqual([])
    expect(compared(100)).toEqual([
      'far slot 1 (Great Tusk): HP 100 in the game, 99 in Showdown’s request',
    ])
  })

  it('reads both teams of the practice battle from the simulator’s requests', () => {
    const game = new Gen9Game({ p1: [...GEN9_TEAM_A], p2: [...GEN9_TEAM_B] }, 'gen9ou')
    for (const [player, sets] of [
      ['p1', GEN9_TEAM_A],
      ['p2', GEN9_TEAM_B],
    ] as const) {
      const side = player === 'p1' ? 'near' : 'far'
      const { team, members } = partyOf(side, sets, game.live[player].request)
      expect(team).toEqual(sets.map(({ species }) => species))
      expect(members.map(({ hp, maxhp }) => hp === maxhp && hp > 200)).toEqual(team.map(() => true))
    }
  })
})

describe('the parties of a battle that brings part of the team (#251)', () => {
  const sets = TEAM.map((species) => ({ species }))
  const request = (...members: Member[]) =>
    ({ side: { pokemon: members } }) as unknown as Parameters<typeof partyOf>[2]
  const two = [member('Dragonite'), member('Gholdengo')]

  it('gives the near side the brought Pokémon alone, in the team’s order, and no hole', () => {
    const near = partyOf('near', sets, request(...two))
    expect(near.team).toEqual(['Gholdengo', 'Dragonite'])
    const game = [read('Gholdengo'), read('Dragonite'), EMPTY, EMPTY, EMPTY, EMPTY]
    expect(compareParty('near', game, near).differences).toEqual([])
    expect(compareParty('near', GAME, near).differences).not.toEqual([])
  })

  it('wants a foe that stayed at home whole, as Team Preview showed it', () => {
    const far = partyOf('far', sets, request(...two))
    expect(far.team).toEqual(TEAM)
    const whole = (name: string, hp = 100) => read(name, { hp, maxHp: 100 })
    const game = (hp: number) => [
      whole('Great Tusk', hp),
      whole('Gholdengo'),
      whole('Dragonite'),
      ...[EMPTY, EMPTY, EMPTY],
    ]
    expect(compareParty('far', game(100), far)).toMatchObject({ differences: [], compared: 3 })
    expect(compareParty('far', game(99), far).differences).toEqual([
      'far slot 1 (Great Tusk): not brought, but not whole in the game',
    ])
  })

  it('finds the foe’s formes that Team Preview hid and no switch has shown', () => {
    const preview = '|poke|p2|Urshifu-*, L50, M|\n|poke|p2|Dragonite, L50|\n'
    const team = ['Urshifu-Rapid-Strike', 'Dragonite']
    expect([...hiddenIn(preview, team)]).toEqual(['Urshifu-Rapid-Strike'])
    const came = `${preview}|switch|p2a: Urshifu|Urshifu-Rapid-Strike, L50, M|100/100`
    expect([...hiddenIn(came, team)]).toEqual([])
  })
})

/** The status words that rom/gen3/src/replay_interpreter.c gives a Pokémon, by the status's name in
 * a request: the constant each entry of its table names, and the word that constant stands for.
 * Sleep names the turns it gives, which lie in the sleep bits. */
function interpreterStatuses() {
  const path = join(import.meta.dirname, '..', 'rom', 'gen3', 'src', 'replay_interpreter.c')
  const table = /sStatus1\[\] =\s*\{([^}]*)\}/.exec(readFileSync(path, 'utf8'))?.[1] ?? ''
  return [...table.matchAll(/\[REPLAY_STATUS_(\w+)\]\s*=\s*(\w+)(?:\((\d+)\))?,/g)].map(
    ([, status = '', value = '', turns]) => {
      const constant = value === 'STATUS1_SLEEP_TURN' ? 'STATUS1_SLEEP' : value
      const bits = (statuses as Partial<Record<string, number>>)[constant] ?? 0
      return { name: status.toLowerCase(), bits, word: turns === undefined ? bits : Number(turns) }
    },
  )
}

describe('the status words of the party check against the interpreter’s table (#230)', () => {
  const table = interpreterStatuses().filter(({ name }) => name !== 'none')

  it('holds each status of the table, and no other', () => {
    expect(Object.fromEntries(table.map(({ name, bits }) => [name, bits]))).toEqual(STATUS_BITS)
  })

  it.each(table)('reads the word the interpreter writes for $name as $name', ({ name, word }) => {
    expect(word).toBeGreaterThan(0)
    const game = [read('Great Tusk', { status: word }), ...GAME.slice(1)]
    const members = [
      member('Great Tusk', { status: name as NonNullable<Member['status']> }),
      ...MEMBERS.slice(0, 2),
    ]
    expect(differences(game, members)).toEqual([])
    expect(differences(game)).toEqual([
      `near slot 1 (Great Tusk): status ${name} in the game, none in Showdown’s request`,
    ])
  })
})
