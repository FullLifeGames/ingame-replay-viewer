// A round of a live double in Black 2 (#199): the menu a request opens, what the two Pokémon's
// picks answer, and their PP. The battles run in @pkmn/sim.
import { describe, expect, it } from 'vitest'

import { trueLog } from '../live/true-log'
import { truthOf } from '../live/truth'
import { buildBattleScript } from '../script/build'
import { setupOf } from './backend/slots'
import { liveStart } from './backend/live-replay'
import { type LiveGame, setOf, startedBattle } from './backend/live-testing'
import { gen5Move } from './backend/names'
import { maxPp } from './backend/party-mon'
import { REPLAY_NUMBERS } from './backend/replay.fixtures'
import { forcedPlaces, liveAnswer, menuOf, nearParty } from './live-round'
import { type Front, menuMoves } from './live-moves'
import type { MenuPick } from './menu'
import { MENU_NUMBERS } from './menu.fixtures'

const DOUBLE = setupOf(MENU_NUMBERS.battle, true)
/** The fixture's battle positions: the foe's two, then the player's two. */
const [FAR_0, NEAR_0, FAR_1, NEAR_1] = [1, 2, 3, 4]
const format = 'gen5doublescustomgame'
const NONE: MenuPick = { kind: 'none' }

const FOES = ['Steelix', 'Blissey', 'Snorlax'].map((species) =>
  setOf(species, ['Splash', 'Earthquake']),
)
const bulky = (species: string, ...moves: string[]) => setOf(species, moves, { level: 100 })
const TEAM = [
  bulky('Dragonite', 'Dragon Claw', 'Hyper Beam', 'Memento', 'Outrage'),
  bulky('Togekiss', 'Helping Hand', 'Air Slash', 'Memento', 'U-turn'),
  bulky('Skarmory', 'Roost'),
  bulky('Gyarados', 'Earthquake'),
]
const HELD = TEAM.map(({ species }) => species)
/** The two leads, by mon IDs of their own. */
const FRONTS = TEAM.slice(0, 2).map(({ species, moves }, i): Front => ({
  ...{ monId: 7 + i, species },
  held: moves.map((name) => ({ move: gen5Move(name), maxPp: maxPp(name, 3) })),
}))

const move = (name: string, target?: number): MenuPick => ({
  kind: 'move',
  move: gen5Move(name),
  ...(target === undefined ? {} : { target }),
})
const change = (slot: number, place: number): MenuPick => ({ kind: 'switch', slot, place })

/** p1's double after the turns of `choices`, and its open request. */
function doubled(team = TEAM, ...choices: readonly string[]) {
  const { game } = startedBattle({ p1: team, p2: FOES }, { format })
  for (const choice of choices) turn(game, choice)
  return { game, request: requestOf(game) }
}

function turn(game: LiveGame, choice: string) {
  expect(game.battle.choose('p1', choice)).toBe(true)
  if (game.battle.sides[1].requestState === 'move') game.battle.choose('p2', 'move 1, move 1')
  game.battle.sendUpdates()
}

function requestOf({ live }: LiveGame) {
  const { request } = live.p1
  if (request === undefined) throw new Error('p1 has no open request')
  return request
}

/** The answer to `picks`, without the request's ID. */
function answer(game: LiveGame, picks: readonly MenuPick[], held: readonly string[] = HELD) {
  const request = requestOf(game)
  const given = liveAnswer(request, picks, { held, lockBars: [], setup: DOUBLE })
  return 'choice' in given ? given.choice.replace(`|${String(request.rqid)}`, '') : given
}

describe('a turn of a double', () => {
  const { game, request } = doubled()

  it('answers two targeted moves, a switch beside a move and a move at the ally', () => {
    expect(answer(game, [move('Dragon Claw', FAR_1), move('Air Slash', FAR_0)])).toBe(
      'move 1 2, move 2 1',
    )
    expect(answer(game, [move('Dragon Claw', NEAR_1), move('Helping Hand', NEAR_0)])).toBe(
      'move 1 -2, move 1 -1',
    )
    expect(answer(game, [change(3, 0), move('Air Slash', FAR_1)])).toBe('switch 4, move 2 2')
  })

  it('names the place whose pick has no answer', () => {
    const same = [change(2, 0), change(2, 1)]
    expect(answer(game, same)).toEqual({ reason: 'twice', place: 1 })
    const bag: MenuPick = { kind: 'other', action: 'BATTLE_ACTION_ITEM' }
    expect(answer(game, [move('Outrage'), bag])).toEqual({ reason: 'other', place: 1 })
    expect(() => answer(game, [move('Outrage'), move('Dragon Claw', FAR_0)])).toThrow(/Dragon Claw/)
  })

  it('opens one menu and sets the PP of both', () => {
    expect(menuOf(request)).toBe('turn')
    expect(forcedPlaces(request)).toEqual([])
    const commands = menuMoves(request, FRONTS).pp.flat()
    const mons = commands.map(({ args }) => args[0])
    expect(mons.filter((mon) => mon === 7)).toHaveLength(8)
    expect(mons.filter((mon) => mon === 8)).toHaveLength(8)
  })
})

describe('a locked Pokémon beside a free one', () => {
  // Scene: Dragonite must recharge on the left while Togekiss picks; both foes stand.
  it('answers any move of the one that recharges', () => {
    const { game } = doubled(TEAM, 'move 2 1, move 2 1')
    expect(answer(game, [move('Dragon Claw', FAR_0), move('Air Slash', FAR_1)])).toBe(
      'move 1, move 2 2',
    )
    expect(answer(game, [change(2, 0), move('Air Slash', FAR_1)])).toEqual({
      reason: 'trapped',
      place: 0,
    })
  })

  it('answers the move Outrage locks and refuses another', () => {
    const { game } = doubled(TEAM, 'move 4, move 2 1')
    expect(answer(game, [move('Outrage'), move('Air Slash', FAR_1)])).toBe('move 1, move 2 2')
    expect(answer(game, [move('Dragon Claw', FAR_0), move('Air Slash', FAR_1)])).toEqual({
      reason: 'locked',
      place: 0,
    })
  })
})

describe('the forced send-ins of a double', () => {
  // Scene: both faint by Memento on one turn, and Black 2 gives the actions sorted by place.
  it('fills both places', () => {
    const { game, request } = doubled(TEAM, 'move 3 1, move 3 2')
    expect([menuOf(request), forcedPlaces(request)]).toEqual(['fainted', [0, 1]])
    expect(answer(game, [change(3, 0), change(2, 1)])).toBe('switch 4, switch 3')
    expect(answer(game, [change(3, 0)])).toEqual({ reason: 'none', place: 1 })
  })

  // Scene: the same with one reserve left, whose place the player picks in the game.
  it('sends one reserve to the place the player picked', () => {
    const { game, request } = doubled(TEAM.slice(0, 3), 'move 3 1, move 3 2')
    expect(forcedPlaces(request)).toEqual([0, 1])
    expect(answer(game, [change(2, 1)])).toBe('pass, switch 3')
    expect(answer(game, [change(2, 0)])).toBe('switch 3, pass')
    turn(game, 'pass, switch 3')
    expect(answer(game, [NONE, move('Roost')], ['Dragonite', 'Skarmory', 'Togekiss'])).toBe(
      'pass, move 1',
    )
    expect(menuMoves(requestOf(game), FRONTS).pp.flat()).not.toContainEqual(
      expect.objectContaining({ args: expect.arrayContaining([7]) as number[] }),
    )
  })

  it('fills the place of a U-turn in the middle of the turn', () => {
    const { game, request } = doubled(TEAM, 'move 1 1, move 4 1')
    expect([menuOf(request), forcedPlaces(request)]).toEqual(['midTurn', [1]])
    expect(answer(game, [change(2, 1)])).toBe('pass, switch 3')
  })
})

describe('the near party of a double', () => {
  it('follows the send-ins of each place', () => {
    const { live, request, script, game } = startedBattle({ p1: TEAM, p2: FOES }, { format })
    const start = liveStart(script, request, REPLAY_NUMBERS, 'battle-gen5-1')
    expect(nearParty(script, start).species).toEqual(HELD)
    turn(game, 'switch 4, switch 3')
    const now = buildBattleScript(trueLog(truthOf(live), game.live.p1.log).log, 'p1')
    const after = ['Gyarados', 'Skarmory', 'Togekiss', 'Dragonite']
    expect(requestOf(game).side?.pokemon.map(({ name }) => name)).toEqual(after)
    expect(nearParty(now, start)).toEqual({
      ...{ species: after, order: [3, 2, 1, 0], slots: [3, 2, 1, 0], lockBars: [] },
    })
  })
})
