import { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { speciesOf } from '../src/gen3/tables/lookup.ts'
import type { PartyMon } from '../src/web/wasm/live-channel.ts'
import { PartiesJudge, type PartiesSeen } from './live-emerald-room-parties.ts'
import { STATUS_BITS } from './wasm-live-parties.ts'

interface Row {
  readonly species: string
  readonly level: number
  readonly condition: string
  readonly active?: boolean
  readonly ability?: string
}

const request = (id: 'p1' | 'p2', rows: readonly Row[]): string =>
  JSON.stringify({
    wait: true,
    side: {
      id,
      name: id,
      pokemon: rows.map(({ species, level, condition, active = false, ability = 'none' }) => ({
        ident: `${id}: ${species}`,
        details: `${species}, L${String(level)}`,
        condition,
        active,
        baseAbility: ability,
        ability,
        stats: {},
        moves: [],
        item: '',
      })),
    },
  })

const parsed = (json: string) => Protocol.parseRequest(json as Protocol.RequestJSON)

/** A Pokémon as the page reads it, its HP as `hp/maxHp`. */
const mon = (species: string, level: number, health: string, status = 0): PartyMon => {
  const [hp = 0, maxHp = 0] = health.split('/').map(Number)
  return {
    species: speciesOf(species).number,
    level,
    hp,
    maxHp,
    status,
  }
}

const NONE: PartyMon = { species: 0, level: 0, hp: 0, maxHp: 0, status: 0 }

const NEAR: readonly Row[] = [
  { species: 'Gogoat', level: 82, condition: '250/300', active: true },
  { species: 'Raikou', level: 80, condition: '300/300 par' },
]
const FAR: readonly Row[] = [
  { species: 'Snorlax', level: 81, condition: '200/400', active: true },
  { species: 'Magnezone', level: 79, condition: '150/300' },
]
/** The far side showed Magnezone first, so it holds slot 1 and fills the slots past the team. */
const LOG = [
  '|switch|p2a: Magnezone|Magnezone, L79|100/100',
  '|-damage|p2a: Magnezone|50/100',
  '|switch|p1a: Gogoat|Gogoat, L82|300/300',
  '|switch|p2a: Snorlax|Snorlax, L81|100/100',
]

const near = (): PartyMon[] => [
  mon('Gogoat', 82, '250/300'),
  mon('Raikou', 80, '300/300', STATUS_BITS.par),
  NONE,
  NONE,
  NONE,
  NONE,
]
const FILLER = mon('Magnezone', 79, '100/100')
const far = (): PartyMon[] => [
  mon('Magnezone', 79, '50/100'),
  mon('Snorlax', 81, '50/100'),
  FILLER,
  FILLER,
  FILLER,
  FILLER,
]

interface Game {
  readonly near?: PartyMon[]
  readonly far?: PartyMon[]
  readonly rows?: { readonly near?: readonly Row[]; readonly far?: readonly Row[] }
  readonly log?: readonly string[]
}

const seen = (game: Game = {}, menu = 1): PartiesSeen => ({
  request: parsed(request('p1', game.rows?.near ?? NEAR)),
  far: request('p2', game.rows?.far ?? FAR),
  log: (game.log ?? LOG).join('\n'),
  parties: { menu, near: game.near ?? near(), far: game.far ?? far() },
})

const faultsOf = (game: Game): string[] => {
  const judge = new PartiesJudge()
  judge.compare({ number: 1, turn: 3 }, seen(game))
  return judge.faults([1])
}

/** `party` with the values of `change` at `slot`. */
const but = (party: PartyMon[], slot: number, change: Partial<PartyMon>): PartyMon[] =>
  party.map((each, at) => (at === slot ? { ...each, ...change } : each))

const AT = 'menu 1 (turn 3): '
const said = (game: string, showdown: string): string =>
  `${game} in the game, ${showdown} in Showdown’s request`

describe('the judge of both parties of a whole battle (#261)', () => {
  it('passes where the game holds both sides as Showdown does', () => {
    const judge = new PartiesJudge()
    judge.compare({ number: 1, turn: 3 }, seen())
    expect(judge.faults([1])).toEqual([])
    expect(judge.saw()).toBe('1 menus, 8 Pokémon compared')
  })

  it('misses a wrong HP near, far on the field and far on the bench, by name', () => {
    expect(faultsOf({ near: but(near(), 0, { hp: 249 }) })).toEqual([
      `${AT}near slot 1 (Gogoat): HP ${said('249', '250')}`,
    ])
    expect(faultsOf({ far: but(far(), 1, { hp: 51 }) })).toEqual([
      `${AT}far slot 2 (Snorlax): HP ${said('51', '50')}`,
    ])
    expect(faultsOf({ far: but(far(), 0, { hp: 49 }) })).toEqual([
      `${AT}far slot 1 (Magnezone): HP 49 in the game, 50 in the log`,
    ])
  })

  it('misses a wrong status and a wrong level', () => {
    expect(faultsOf({ near: but(near(), 1, { status: 0 }) })).toEqual([
      `${AT}near slot 2 (Raikou): status ${said('none', 'par')}`,
    ])
    expect(faultsOf({ far: but(far(), 1, { level: 80 }) })).toEqual([
      `${AT}far slot 2 (Snorlax): level ${said('80', '81')}`,
    ])
  })

  // Scene: the foe's Magnezone healed on the bench with no line, so only its request knows.
  it('judges a benched foe by the log, and the near side’s bench by the request', () => {
    const healed = FAR.map((row, at) => (at === 1 ? { ...row, condition: '250/300' } : row))
    expect(faultsOf({ rows: { far: healed } })).toEqual([])
    expect(faultsOf({ rows: { far: healed }, far: but(far(), 0, { hp: 84 }) })).toEqual([
      `${AT}far slot 1 (Magnezone): HP 84 in the game, 50 in the log`,
    ])
    expect(faultsOf({ near: but(near(), 1, { hp: 200 }) })).toEqual([
      `${AT}near slot 2 (Raikou): HP ${said('200', '300')}`,
    ])
  })

  // Showdown's log shows a disguised Zoroark as Snorlax, and the game holds Zoroark's numbers there.
  it('reads a foe’s disguise from the request and the log', () => {
    const foes: Row[] = [
      { species: 'Zoroark', level: 81, condition: '150/300', active: true, ability: 'illusion' },
      { species: 'Snorlax', level: 81, condition: '400/400' },
    ]
    const game: Game = {
      rows: { far: foes },
      log: ['|switch|p2a: Snorlax|Snorlax, L81|100/100'],
      far: Array.from({ length: 6 }, (_, at) =>
        at === 0 ? mon('Snorlax', 81, '50/100') : mon('Snorlax', 81, '100/100'),
      ),
    }
    expect(faultsOf(game)).toEqual([])
    const wrong = but(game.far ?? [], 0, { hp: 100 })
    expect(faultsOf({ ...game, far: wrong })).toEqual([
      `${AT}far slot 1 (Snorlax): HP ${said('100', '50')}`,
    ])
  })

  // Scene (#271): in a double Mienshao fainted at p2b and stays there without a replacement, while
  // Zoroark stands disguised as Mienshao at p2a. A hit ends the disguise, and Mienshao's slot in
  // the game keeps Zoroark's numbers.
  const FALLEN: Row = { species: 'Mienshao', level: 80, condition: '0 fnt', active: true }
  const FOX: Row = {
    species: 'Zoroark',
    level: 80,
    condition: '19/100',
    active: true,
    ability: 'illusion',
  }
  const DISGUISED = [
    '|switch|p2a: Mienshao|Mienshao, L80|100/100',
    '|switch|p2b: Mienshao|Mienshao, L80|100/100',
    '|faint|p2b: Mienshao',
  ]
  const REVEALED = [...DISGUISED, '|replace|p2a: Zoroark|Zoroark, L80']
  const foxGame = (log: string[], mienshao: string): Game => ({
    rows: { far: [FOX, FALLEN] },
    log,
    far: [
      mon('Mienshao', 80, mienshao),
      ...(log === REVEALED ? [mon('Zoroark', 80, '19/100')] : []),
      ...Array.from({ length: log === REVEALED ? 4 : 5 }, () => mon('Mienshao', 80, '100/100')),
    ],
  })
  const atMenus = (...games: Game[]): string[] => {
    const judge = new PartiesJudge()
    games.forEach((game, at) => {
      judge.compare({ number: at + 1, turn: at + 1 }, seen(game, at + 1))
    })
    return judge.faults(games.map((_, at) => at + 1))
  }

  it('leaves out a fainted foe in whose slot a disguise’s numbers stand', () => {
    expect(atMenus(foxGame(DISGUISED, '19/100'), foxGame(REVEALED, '19/100'))).toEqual([])
  })

  it('learns of a disguise that came and went between two menus', () => {
    expect(atMenus(foxGame(REVEALED, '19/100'))).toEqual([])
  })

  it('misses a fainted foe with HP where no disguise was', () => {
    const log = ['|switch|p2a: Mienshao|Mienshao, L80|100/100', '|faint|p2a: Mienshao']
    const hurt = foxGame(DISGUISED, '19/100').far
    expect(faultsOf({ rows: { far: [FALLEN] }, log, far: hurt ?? [] })).toEqual([
      'menu 1 (turn 3): far slot 1 (Mienshao): HP 19 in the game, 0 in Showdown’s request',
    ])
  })

  it('reads sample teams with Team Preview by their sets', () => {
    const species = (rows: readonly Row[]) => rows.map((row) => ({ species: row.species }))
    const judge = new PartiesJudge({ near: species(NEAR), far: species(FAR) })
    const party = [
      mon('Snorlax', 81, '50/100'),
      mon('Magnezone', 79, '50/100'),
      NONE,
      NONE,
      NONE,
      NONE,
    ]
    judge.compare({ number: 1, turn: 1 }, seen({ far: party }))
    expect(judge.faults([1])).toEqual([])
  })

  it('misses a menu that it did not compare', () => {
    const judge = new PartiesJudge()
    judge.compare({ number: 1, turn: 1 }, seen())
    expect(judge.faults([1, 2])).toEqual(['menu 2: the parties were not compared'])
    expect(new PartiesJudge().faults([])).toEqual(['no menu was compared'])
  })

  it('misses where the page or the other player gives nothing to compare', () => {
    const lacking = (part: Partial<PartiesSeen>) => {
      const judge = new PartiesJudge()
      judge.compare({ number: 2, turn: 1 }, { ...seen({}, 2), ...part })
      return judge.faults([2])
    }
    const none = ['menu 2 (turn 1): the page gives no parties of this menu']
    expect(lacking({ parties: undefined })).toEqual(none)
    expect(lacking({ parties: seen({}, 1).parties })).toEqual(none)
    expect(lacking({ far: undefined })).toEqual(['menu 2 (turn 1): no request of the other player'])
  })
})
