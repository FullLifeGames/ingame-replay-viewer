import { Battle, Dex } from '@pkmn/sim'
import type { ID, Pokemon } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { aimsOf, answerAll, answerTo } from './answer'
import type { PlacePick } from './answer'
import { NO_BATTLE, receive } from './battle'
import { KNOWN, member, requestLine } from './testing'

const move = (slot: number, target?: number): PlacePick => ({
  kind: 'move',
  slot,
  ...(target === undefined ? {} : { target }),
})
const change = (slot: number): PlacePick => ({ kind: 'switch', slot })
const PASS: PlacePick = { kind: 'pass' }

const shown = (id: string, target: string, disabled = false) => ({
  ...{ move: id, id, pp: 8, maxpp: 8, target, disabled },
})
const MOVES = [
  shown('dragonclaw', 'normal'),
  shown('earthquake', 'allAdjacent'),
  shown('helpinghand', 'adjacentAlly'),
  shown('surf', 'allAdjacent', true),
]
const LOCKED = { moves: [{ move: 'Outrage', id: 'outrage' }], trapped: true }

const NAMES = ['Garchomp', 'Zapdos', 'Heatran', 'Latias']
/** A party of four with two in place; the ones named in `down` fainted. */
const party = (...down: string[]) =>
  NAMES.map((name, at) =>
    member(name, {
      active: at < 2,
      moves: KNOWN,
      ...(down.includes(name) ? { condition: '0 fnt' } : {}),
    }),
  )

/** The request with `fields`, as the server's line brings it. */
function requestOf(fields: object, team = party()) {
  const { request } = receive(NO_BATTLE, requestLine(fields, team))
  if (request === undefined) throw new Error('no request is open')
  return request
}

const answer = (fields: object, picks: readonly PlacePick[], team = party()) =>
  answerAll(requestOf(fields, team), picks)

const TURN = { active: [{ moves: MOVES }, { moves: MOVES }] }
const BOTH = { forceSwitch: [true, true] }

describe('a double’s answer', () => {
  it.each([
    ['two moves with their targets', TURN, [move(0, 2), move(0, -1)], 'move 1 2, move 1 -1|7'],
    ['a move beside a switch', TURN, [move(0, 1), change(3)], 'move 1 1, switch 4|7'],
    ['a move with no target to pick', TURN, [move(1), move(2, -1)], 'move 2, move 3 -1|7'],
    [
      'the move a Pokémon is locked in',
      { active: [LOCKED, { moves: MOVES }] },
      [move(0), move(1)],
      'move 1, move 2|7',
    ],
    ['two send-ins', BOTH, [change(3), change(2)], 'switch 4, switch 3|7'],
    [
      'one send-in on the left',
      { forceSwitch: [true, false] },
      [change(2), PASS],
      'switch 3, pass|7',
    ],
    [
      'one send-in on the right',
      { forceSwitch: [false, true] },
      [PASS, change(2)],
      'pass, switch 3|7',
    ],
  ])('is %s', (_, fields, picks, choice) => {
    expect(answer(fields, picks)).toEqual({ choice })
  })

  // Scene: Zapdos fainted and no reserve is left, so it stays in its place while Garchomp fights.
  it('passes for a fainted Pokémon beside a living one', () => {
    const down = party('Zapdos', 'Heatran', 'Latias')
    expect(answer(TURN, [move(0, 2), PASS], down)).toEqual({ choice: 'move 1 2, pass|7' })
    expect(answer(TURN, [PASS, move(0, 2)], party('Garchomp'))).toEqual({
      choice: 'pass, move 1 2|7',
    })
    expect(answer(TURN, [move(0, 2), move(1)], down)).toEqual({ reason: 'fainted', place: 1 })
  })

  // Scene: both fainted on one turn, and one reserve is left for the two places.
  it('sends the one reserve to either place', () => {
    const last = party('Garchomp', 'Zapdos', 'Latias')
    expect(answer(BOTH, [change(2), PASS], last)).toEqual({ choice: 'switch 3, pass|7' })
    expect(answer(BOTH, [PASS, change(2)], last)).toEqual({ choice: 'pass, switch 3|7' })
    expect(answer(BOTH, [PASS, PASS], last)).toEqual({ reason: 'none', place: 1 })
  })
})

describe('the reason a double’s picks have no answer, with the place', () => {
  it.each([
    [{ reason: 'target', place: 0 }, 'a move with no target', TURN, [move(0), move(1)]],
    [
      { reason: 'target', place: 1 },
      'a target on the Pokémon itself',
      TURN,
      [move(1), move(0, -2)],
    ],
    [{ reason: 'target', place: 0 }, 'a target past the places', TURN, [move(0, 3), move(1)]],
    [
      { reason: 'target', place: 0 },
      'a target of a move that takes none',
      TURN,
      [move(1, 1), move(1)],
    ],
    [{ reason: 'target', place: 0 }, 'a foe for a move at the ally', TURN, [move(2, 1), move(1)]],
    [{ reason: 'twice', place: 1 }, 'one Pokémon for both places', TURN, [change(2), change(2)]],
    [
      { reason: 'twice', place: 1 },
      'one Pokémon for both places after two faints',
      BOTH,
      [change(2), change(2)],
    ],
    [{ reason: 'active', place: 1 }, 'the Pokémon beside it', TURN, [move(1), change(0)]],
    [{ reason: 'disabled', place: 1 }, 'a disabled move', TURN, [move(1), move(3)]],
    [{ reason: 'none', place: 1 }, 'no pick for a place that must act', TURN, [move(1), PASS]],
    [{ reason: 'none', place: 1 }, 'a missing pick', TURN, [move(1)]],
    [
      { reason: 'other', place: 0 },
      'a move where a Pokémon must come in',
      BOTH,
      [move(0), change(2)],
    ],
    [
      { reason: 'other', place: 0 },
      'a lead during a turn',
      TURN,
      [{ kind: 'lead', slot: 0 }, move(1)],
    ],
    [{ reason: 'other', place: 2 }, 'a third pick', TURN, [move(1), move(1), move(1)]],
  ] as const)('is %o for %s', (refused, _, fields, picks) => {
    expect(answer(fields, picks)).toEqual(refused)
  })

  it('is trapped for a switch of a trapped Pokémon', () => {
    const trapped = { active: [{ moves: MOVES }, { moves: MOVES, trapped: true }] }
    expect(answer(trapped, [move(1), change(2)])).toEqual({ reason: 'trapped', place: 1 })
  })

  it('is locked for another move than the one the Pokémon must use', () => {
    const locked = { active: [LOCKED, { moves: MOVES }] }
    expect(answer(locked, [move(1), move(1)])).toEqual({ reason: 'locked', place: 0 })
  })

  it('is none while both wait for a reserve that is left', () => {
    expect(answer(BOTH, [change(2), PASS])).toEqual({ reason: 'none', place: 1 })
  })

  it('is wait while the other player decides', () => {
    expect(answer({ wait: true }, [])).toEqual({ reason: 'wait', place: 0 })
  })
})

describe('a single’s answer', () => {
  it('reads as answerTo writes it', () => {
    const single = { active: [{ moves: MOVES, canTerastallize: 'Water' }] }
    const [first, ...rest] = party()
    const team = [first, ...rest.map((one) => ({ ...one, active: false }))].flatMap(
      (one) => one ?? [],
    )
    const picks = [
      { kind: 'move', slot: 0 },
      { kind: 'move', slot: 0, gimmick: 'terastallize' },
      { kind: 'move', slot: 3 },
      { kind: 'switch', slot: 2 },
      { kind: 'switch', slot: 0 },
    ] as const
    for (const fields of [single, { forceSwitch: [true] }, { teamPreview: true }]) {
      const request = requestOf(fields, team)
      for (const pick of [...picks, { kind: 'lead', slot: 1 } as const]) {
        const one = answerTo(request, pick)
        const all = answerAll(request, [pick])
        expect(all).toEqual('choice' in one ? one : { ...one, place: 0 })
      }
    }
    expect(answerAll(requestOf(single, team), [PASS])).toEqual({ reason: 'none', place: 0 })
  })

  it('writes Tera after the target', () => {
    const tera = { active: [{ moves: MOVES, canTerastallize: 'Water' }, { moves: MOVES }] }
    const picks: PlacePick[] = [
      { kind: 'move', slot: 0, target: 2, gimmick: 'terastallize' },
      move(1),
    ]
    expect(answer(tera, picks)).toEqual({ choice: 'move 1 2 terastallize, move 2|7' })
  })
})

// The simulator decides which moves take a target and which places one may name.
describe('aimsOf', () => {
  const set = (species: string) => ({
    ...{ name: species, species, ability: '', item: '', nature: 'Hardy', gender: '' },
    ...{ moves: ['splash'], level: 100 },
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
  })
  const battle = new Battle({ formatid: 'gen5doublescustomgame@@@!Team Preview' as ID })
  for (const player of ['p1', 'p2'] as const) {
    battle.setPlayer(player, { name: player, team: NAMES.map(set) })
  }
  const kinds = [...new Set(Dex.moves.all().map(({ target }) => target))]

  it('gives the places the simulator takes, for every target of the dex', () => {
    const places = [-2, -1, 1, 2]
    const taken = kinds.map((kind) => [
      kind,
      [0, 1].map((place) =>
        battle.actions.targetTypeChoices(kind)
          ? places.filter((at) =>
              battle.validTargetLoc(at, battle.sides[0].active[place] as Pokemon, kind),
            )
          : [],
      ),
    ])
    const ours = kinds.map((kind) => [
      kind,
      [0, 1].map((place) => aimsOf(kind, place, 2).toSorted((a, b) => a - b)),
    ])
    expect(kinds.length).toBeGreaterThan(5)
    expect(ours).toEqual(taken)
  })

  it('gives none in a single or for a move the request gives no target', () => {
    expect(aimsOf('normal', 0, 1)).toEqual([])
    expect(aimsOf(undefined, 0, 2)).toEqual([])
  })
})
