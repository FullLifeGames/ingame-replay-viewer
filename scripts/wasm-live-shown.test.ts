import { describe, expect, it } from 'vitest'

import { speciesOf } from '../src/gen3/tables/lookup'
import statuses from '../src/gen3/tables/statuses.json'
import { compareParty, type Member, type MonRead, partyOf } from './wasm-live-parties.ts'
import { RandomJudge } from './wasm-live-random.ts'
import { shownIn } from './wasm-live-shown.ts'

const lines = (...all: string[]) => all.join('\n')

const IN = '|switch|p2a: Slowy|Slowbro, L84, M|100/100'

describe('what the log last showed of each foe (#261)', () => {
  it('takes the HP and status of a switch, by the species and not the name', () => {
    const log = lines(
      IN,
      '|switch|p1a: Gogoat|Gogoat, L88|1/1',
      '|drag|p2a: Raikou|Raikou|40/100 par',
    )
    expect(Object.fromEntries(shownIn(log))).toEqual({
      Slowbro: { hp: 100, status: 'none' },
      Raikou: { hp: 40, status: 'par' },
    })
  })

  it.each([
    ['|-damage|p2a: Slowy|33/100', { hp: 33, status: 'none' }],
    ['|-damage|p2a: Slowy|0 fnt', { hp: 0, status: 'fnt' }],
    ['|-heal|p2: Slowy|50/100 brn|[from] move: Revival Blessing', { hp: 50, status: 'brn' }],
    ['|-sethp|p2a: Slowy|61/100|[from] move: Pain Split|[silent]', { hp: 61, status: 'none' }],
    ['|-status|p2a: Slowy|tox', { hp: 100, status: 'tox' }],
    ['|faint|p2a: Slowy', { hp: 0, status: 'fnt' }],
  ])('follows %s', (line, shown) => {
    expect(shownIn(lines(IN, line)).get('Slowbro')).toEqual(shown)
  })

  it('takes a status off by its cure, at the position or on the bench, and a team’s', () => {
    const hurt = lines(IN, '|-status|p2a: Slowy|par', '|switch|p2a: Raikou|Raikou|100/100 slp')
    const cured = shownIn(lines(hurt, '|-curestatus|p2: Slowy|par|[from] ability: Natural Cure'))
    expect([cured.get('Slowbro')?.status, cured.get('Raikou')?.status]).toEqual(['none', 'slp'])
    const all = shownIn(lines(hurt, '|-cureteam|p2a: Raikou|[from] move: Aromatherapy'))
    expect([all.get('Slowbro')?.status, all.get('Raikou')?.status]).toEqual(['none', 'none'])
  })

  // The line of a disguise's end holds no HP: Zoroark has what its position showed.
  it('gives a revealed Zoroark what its position showed, also after Ally Switch', () => {
    const log = lines(
      '|switch|p2a: Munki|Munkidori, L79|100/100',
      '|switch|p2b: Slowy|Slowbro, L84|100/100',
      '|swap|p2a: Munki|1|[from] move: Ally Switch',
      '|-damage|p2b: Munki|44/100 psn',
      '|replace|p2b: Zoroark|Zoroark, L83, M',
      '|switch|p2b: Raikou|Raikou|100/100',
    )
    expect(shownIn(log).get('Zoroark')).toEqual({ hp: 44, status: 'psn' })
  })
})

const foe = (species: string, more: Partial<Member> = {}): Member => ({
  speciesForme: species,
  level: 80,
  hp: 300,
  maxhp: 300,
  fainted: false,
  active: false,
  ...more,
})

const held = (species: string, values: Partial<MonRead> = {}): MonRead => ({
  species: speciesOf(species).number,
  hp: 100,
  maxHp: 100,
  status: 0,
  level: 80,
  ...values,
})

/** Slowbro went back at 40, where Regenerator healed it without a line. */
const HEALED = lines(
  '|switch|p2a: Slowbro|Slowbro, L80|100/100',
  '|-damage|p2a: Slowbro|40/100',
  '|switch|p2a: Raikou|Raikou, L80|100/100',
)

const request = (rows: readonly Member[]) => ({ side: { pokemon: rows } }) as never

const TEAM = [{ species: 'Raikou' }, { species: 'Slowbro' }]
const ROWS = [foe('Raikou', { active: true }), foe('Slowbro', { hp: 220 })]

const farOff = (game: readonly MonRead[], log = HEALED, rows = ROWS) =>
  compareParty('far', game, partyOf('far', TEAM, request(rows), log))

const AT = 'far slot 2 (Slowbro): '

describe('the judge of a benched foe (#261)', () => {
  it('passes the game’s old HP where the log told no heal, and counts it as compared', () => {
    expect(farOff([held('Raikou'), held('Slowbro', { hp: 40 })])).toEqual({
      differences: [],
      compared: 2,
      faintedStatuses: 0,
    })
  })

  it('fails on lower than the log, and on the request’s healed HP', () => {
    expect(farOff([held('Raikou'), held('Slowbro', { hp: 30 })]).differences).toEqual([
      `${AT}HP 30 in the game, 40 in the log`,
    ])
    expect(farOff([held('Raikou'), held('Slowbro', { hp: 74 })]).differences).toEqual([
      `${AT}HP 74 in the game, 40 in the log`,
    ])
  })

  it('takes the status from the log too', () => {
    const psn = lines(HEALED, '|-status|p2: Slowbro|psn')
    const game = [held('Raikou'), held('Slowbro', { hp: 40, status: statuses.STATUS1_POISON })]
    expect(farOff(game, psn).differences).toEqual([])
    expect(farOff(game).differences).toEqual([`${AT}status psn in the game, none in the log`])
  })

  it('judges a foe on the field by the request', () => {
    const rows = [foe('Slowbro', { hp: 220, active: true }), foe('Raikou')]
    expect(farOff([held('Raikou'), held('Slowbro', { hp: 40 })], HEALED, rows).differences).toEqual(
      [`${AT}HP 40 in the game, 74 in Showdown’s request`],
    )
  })

  it('judges the near side by the request, whatever the log shows', () => {
    const log = HEALED.replaceAll('p2a', 'p1a')
    const party = partyOf('near', TEAM, request(ROWS), log)
    const game = [held('Raikou', { hp: 300, maxHp: 300 }), held('Slowbro', { hp: 120, maxHp: 300 })]
    expect(compareParty('near', game, party).differences).toEqual([
      'near slot 2 (Slowbro): HP 120 in the game, 220 in Showdown’s request',
    ])
  })

  it('goes by the log in a random battle as well', () => {
    const judge = new RandomJudge(request([]))
    const log = lines(HEALED, '|switch|p2a: Raikou|Raikou, L80|100/100')
    const party = judge.party('far', request(ROWS), log, [])
    const game = [held('Slowbro', { hp: 40 }), held('Raikou')]
    expect(compareParty('far', game, party).differences).toEqual([])
  })
})

// A foe's Zoroark that comes in as another and faints in the same turn: no step of a judge sees the
// disguise, and the slot of the one it copied holds 0 HP, though that one is well on the bench.
const HIT = lines(
  IN,
  '|switch|p2a: Raikou|Raikou, L80|100/100',
  '|-damage|p2a: Raikou|0 fnt',
  '|replace|p2a: Zoroark|Zoroark, L83',
  '|faint|p2a: Zoroark',
  '|switch|p2a: Slowy|Slowbro, L84, M|100/100',
)

/** Its own move takes it: no line ends the disguise. */
const ITSELF = lines(
  IN,
  '|switch|p2a: Raikou|Raikou, L80|100/100',
  '|move|p2a: Raikou|Memento|p1a: Gogoat',
  '|faint|p2a: Raikou',
  '|switch|p2a: Slowy|Slowbro, L84, M|100/100',
)

describe('a foe that the log showed fainted and that is not (#261)', () => {
  const rows = [foe('Slowbro', { active: true }), foe('Raikou')]
  const fallen = (values: Partial<MonRead> = {}) => [
    held('Raikou', { hp: 0, ...values }),
    held('Slowbro'),
  ]

  it.each([
    ['fell to a hit that ended its disguise', HIT],
    ['fainted by its own move under the disguise', ITSELF],
  ])('passes the game’s fainted slot where the disguised foe %s', (_, log) => {
    // The game keeps a fainted one's status, so none and a burn both stand.
    for (const status of [0, statuses.STATUS1_BURN]) {
      expect(farOff(fallen({ status }), log, rows)).toEqual({
        differences: [],
        compared: 2,
        faintedStatuses: 1,
      })
    }
  })

  it('still fails a slot that the log shows fainted and the game does not', () => {
    expect(farOff(fallen({ hp: 40 }), HIT, rows).differences).toEqual([
      'far slot 1 (Raikou): HP 40 in the game, 0 in the log',
    ])
  })

  it('takes the status again once the foe is in as itself', () => {
    const back = lines(HIT, '|switch|p2a: Raikou|Raikou, L80|100/100')
    const own = [foe('Raikou', { active: true }), foe('Slowbro')]
    const game = [held('Raikou', { status: statuses.STATUS1_BURN }), held('Slowbro')]
    expect(farOff(game, back, own).differences).toEqual([
      'far slot 1 (Raikou): status brn in the game, none in Showdown’s request',
    ])
  })

  it('goes by the same rule in a random battle', () => {
    const judge = new RandomJudge(request([]))
    const party = judge.party('far', request(rows), HIT, [])
    const game = [held('Slowbro'), held('Raikou', { hp: 0 })]
    expect(compareParty('far', game, party).differences).toEqual([])
  })
})

// Zoroark leaves as itself and comes back as another, and its own recoil or Life Orb takes it: no
// line ends the disguise. The request shows Zoroark fainted and still on the field, while the game
// holds its own slot as the log last showed it and the fallen one in the copied slot.
const UNDER = lines(
  '|switch|p2a: Zoroark|Zoroark, L83, M|100/100',
  '|-status|p2a: Zoroark|brn',
  '|-damage|p2a: Zoroark|3/100 brn|[from] brn',
  '|switch|p2a: Raikou|Raikou, L80|3/100 brn',
  '|-damage|p2a: Raikou|0 fnt|[from] item: Life Orb',
  '|faint|p2a: Raikou',
)

describe('a disguised foe that fell under another name, its own slot (#261)', () => {
  const fell = (more: Partial<Member> = {}) =>
    foe('Zoroark', { active: true, fainted: true, hp: 0, maxhp: 0, ...more })
  const off = (hp: number, row: Member, log = UNDER) => {
    const game = [held('Zoroark', { hp, status: statuses.STATUS1_BURN })]
    const party = partyOf('far', [{ species: 'Zoroark' }], request([row]), log)
    return compareParty('far', game, party).differences
  }

  it('holds what the log last showed of it', () => {
    const row = fell({ baseAbility: 'illusion' as never })
    expect(off(3, row)).toEqual([])
    expect(off(0, row)).toEqual(['far slot 1 (Zoroark): HP 0 in the game, 3 in the log'])
  })

  it('is judged by the request once the log shows it fainted', () => {
    const log = lines(
      UNDER,
      '|switch|p2a: Zoroark|Zoroark, L83, M|3/100 brn',
      '|faint|p2a: Zoroark',
    )
    const row = fell({ baseAbility: 'illusion' as never })
    expect(off(0, row, log)).toEqual([])
    expect(off(3, row, log)).toHaveLength(1)
  })

  it('is one with Illusion alone', () => {
    expect(off(3, fell())).toEqual([
      'far slot 1 (Zoroark): HP 3 in the game, 0 in Showdown’s request',
    ])
  })
})
