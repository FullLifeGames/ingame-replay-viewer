import { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { NO_BATTLE } from '../live/battle'
import { trueLog } from '../live/true-log'
import { truthOf } from '../live/truth'
import { buildBattleScript } from '../script/build'
import { playStopOf } from './backend/live-refusal'
import { liveStart } from './backend/live-replay'
import { LIVE_TEAMS, setOf, startedBattle } from './backend/live-testing'
import { baseSpecie, gen5Move } from './backend/names'
import { REPLAY_NUMBERS } from './backend/replay.fixtures'
import { liveAnswer, liveReady, menuOf, nearParty, ppCommands } from './live-round'
import type { MenuPick } from './menu'
import { MENU_NUMBERS } from './menu.fixtures'

/** A player's member in a request, by species, with its moves' IDs. */
const member = (species: string, moves: readonly string[], rest: object = {}) => ({
  ident: `p1: ${species}`,
  details: `${species}, M`,
  condition: '300/300',
  active: false,
  stats: { atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
  moves,
  baseAbility: 'pressure',
  item: '',
  pokeball: 'pokeball',
  ...rest,
})

const STARMIE = ['hydropump', 'rapidspin', 'hiddenpowerfire', 'return102']
const STAR = member('Starmie', STARMIE, { active: true })
const FERRO = member('Ferrothorn', ['gyroball', 'powerwhip', 'stealthrock', 'protect'])
const DRAGO = member('Dragonite', ['outrage', 'earthquake', 'roost', 'dragondance'])
const TEAM = [STAR, FERRO, DRAGO]

/** The active list as Showdown sends it: every move with its PP, Hidden Power with its type and
 * power, Return with its power. */
const ACTIVE = [
  { move: 'Hydro Pump', id: 'hydropump', pp: 7, maxpp: 8, target: 'normal' },
  { move: 'Rapid Spin', id: 'rapidspin', pp: 64, maxpp: 64, target: 'normal' },
  { move: 'Hidden Power Fire 70', id: 'hiddenpowerfire70', pp: 24, maxpp: 24, target: 'normal' },
  { move: 'Return 102', id: 'return102', pp: 0, maxpp: 32, target: 'normal' },
]

const request = (fields: object, pokemon: readonly object[] = TEAM) =>
  Protocol.parseRequest(
    JSON.stringify({
      ...fields,
      side: { name: 'Alice', id: 'p1', pokemon },
      rqid: 7,
    }) as Protocol.RequestJSON,
  )

const MOVE = request({ active: [{ moves: ACTIVE }] })
const HELD = ['Starmie', 'Ferrothorn', 'Dragonite']
const move = (name: string) => ({ kind: 'move', move: gen5Move(name) }) as const

/** The answer to a single's one pick, with the party `held` in the game's order. */
const answer = (at: Protocol.Request, pick: MenuPick, held: readonly string[] = HELD) =>
  liveAnswer(at, [pick], { held, lockBars: [], setup: MENU_NUMBERS.battle.single })
/** An answer that a place's pick has none for. */
const refused = (reason: string) => ({ reason, place: 0 })

describe('menuOf', () => {
  // Scene: the turn's lines played, and Showdown asks for the next action.
  it('opens the turn menu for a request for a move', () => {
    expect(menuOf(MOVE)).toBe('turn')
  })

  // Scene: the player's lead fainted, and Showdown asks who comes in.
  it('opens the party list after a faint for a forced switch of a fainted front', () => {
    const fainted = [{ ...STAR, condition: '0 fnt' }, FERRO, DRAGO]
    expect(menuOf(request({ forceSwitch: [true] }, fainted))).toBe('fainted')
  })

  // Scene: U-turn hit, and its user stands while Showdown asks who comes in.
  it('opens the party list in the middle of a turn after U-turn', () => {
    expect(menuOf(request({ forceSwitch: [true] }))).toBe('midTurn')
  })

  // Scene: the foe decides alone, or the battle is at Team Preview.
  it('opens no menu while the player waits or at Team Preview', () => {
    expect(menuOf(request({ wait: true }))).toBeUndefined()
    expect(menuOf(request({ teamPreview: true }))).toBeUndefined()
  })
})

describe('liveAnswer', () => {
  it('gives a move by its place in the active list', () => {
    expect(answer(MOVE, move('Rapid Spin'))).toEqual({ choice: 'move 2|7' })
  })

  // Scene: the game names Hidden Power and Return by their base move; Showdown adds the type and
  // the power.
  it('finds Hidden Power and Return by their base move', () => {
    expect(answer(MOVE, move('Hidden Power'))).toEqual({ choice: 'move 3|7' })
    expect(answer(MOVE, move('Return'))).toEqual({ choice: 'move 4|7' })
  })

  // Scene: Dragonite is locked into Outrage, and the player picks Earthquake in the game's menu.
  it('answers locked for a move the locked active list lacks', () => {
    const front = [{ ...DRAGO, active: true }, FERRO, { ...STAR, active: false }]
    const locked = request({ active: [{ moves: [{ move: 'Outrage', id: 'outrage' }] }] }, front)
    const held = ['Dragonite', 'Ferrothorn', 'Starmie']
    expect(answer(locked, move('Earthquake'), held)).toEqual(refused('locked'))
    expect(answer(locked, move('Outrage'), held)).toEqual({ choice: 'move 1|7' })
  })

  it('throws by name on a move the front does not know', () => {
    expect(() => answer(MOVE, move('Surf'))).toThrow(/Surf/)
    expect(playStopOf(() => answer(MOVE, move('Surf')))).toEqual({
      kind: 'move',
      move: 'Surf',
    })
  })

  it('gives a switch by its slot in the party order of now', () => {
    expect(answer(MOVE, { kind: 'switch', slot: 2, place: 0 })).toEqual({ choice: 'switch 3|7' })
    const forced = request({ forceSwitch: [true] })
    expect(answer(forced, { kind: 'switch', slot: 2, place: 0 })).toEqual({ choice: 'switch 3|7' })
  })

  // Scene: the game's party and Showdown's request disagree on who stands in a slot.
  it('throws by name when the slot holds another base species than the request', () => {
    const held = ['Starmie', 'Dragonite', 'Ferrothorn']
    expect(() => answer(MOVE, { kind: 'switch', slot: 1, place: 0 }, held)).toThrow(
      /Dragonite.*Ferrothorn/,
    )
    expect(playStopOf(() => answer(MOVE, { kind: 'switch', slot: 1, place: 0 }, held))).toEqual({
      kind: 'slot',
      slot: 2,
      game: 'Dragonite',
      showdown: 'Ferrothorn',
    })
  })

  // Scene: the client answered with no Pokémon to send, or the player opened the bag or ran.
  it('refuses no pick and an action Showdown has no answer for', () => {
    expect(answer(MOVE, { kind: 'none' })).toEqual(refused('none'))
    expect(answer(request({ forceSwitch: [true] }), { kind: 'none' })).toEqual(refused('none'))
    expect(answer(MOVE, { kind: 'other', action: 'BATTLE_ACTION_ESCAPE' })).toEqual(
      refused('other'),
    )
  })

  it('answers nothing while the player waits', () => {
    expect(answer(request({ wait: true }), move('Surf'))).toEqual(refused('wait'))
  })
})

describe('ppCommands', () => {
  // Scene: before each turn's menu but the first, the front's PP must show Showdown's numbers.
  it("sets each of the front's moves to the request's PP, by the move's place", () => {
    const commands = ppCommands(MOVE, [9]).flat()
    expect(commands.map(({ command, args }) => `${command} ${args.join(',')}`)).toEqual([
      'SC_OP_SUBTRACT_PP 9,0,8',
      'SC_OP_ADD_PP 9,0,7',
      'SC_OP_SUBTRACT_PP 9,1,64',
      'SC_OP_ADD_PP 9,1,64',
      'SC_OP_SUBTRACT_PP 9,2,24',
      'SC_OP_ADD_PP 9,2,24',
      'SC_OP_SUBTRACT_PP 9,3,32',
    ])
  })

  it('sets nothing for a locked list with no PP, or a request for no move', () => {
    const locked = request({ active: [{ moves: [{ move: 'Outrage', id: 'outrage' }] }] })
    expect(ppCommands(locked, [9])).toEqual([])
    expect(ppCommands(request({ forceSwitch: [true] }), [9])).toEqual([])
  })
})

// Scene: the player's Zoroark leads as Dragonite. Black 2's menus hold Zoroark's own moves and its
// party list Zoroark itself, as the request does (#199).
describe('a Zoroark of the player’s in front', () => {
  const fox = setOf('Zoroark', ['Night Daze', 'U-turn'], { ability: 'Illusion' })
  const p1 = [fox, setOf('Skarmory', ['Roost']), setOf('Dragonite', ['Roost'])]
  const { live, request: first } = startedBattle({ p1, p2: LIVE_TEAMS.p2 })
  const script = buildBattleScript(trueLog(truthOf(live), live.log).log, 'p1')
  const held = nearParty(script, liveStart(script, first, REPLAY_NUMBERS, 'battle-gen5-1')).species

  it('answers its move and a switch to the Pokémon it poses as', () => {
    expect(live.log).toContain('|switch|p1a: Dragonite|')
    expect(held).toEqual(['Zoroark', 'Skarmory', 'Dragonite'])
    expect(answer(first, move('U-turn'), held)).toEqual({
      choice: `move 2|${String(first.rqid)}`,
    })
    expect(answer(first, { kind: 'switch', slot: 2, place: 0 }, held)).toEqual({
      choice: `switch 3|${String(first.rqid)}`,
    })
  })
})

// Scene: Dragonite hit with Hyper Beam and must recharge. Showdown lists the one move "recharge",
// which no Pokémon knows, and Black 2's menu holds Dragonite's own four.
describe('the turn after Hyper Beam', () => {
  const beamer = setOf('Dragonite', ['Roost', 'Hyper Beam', 'Outrage'])
  const foes = ['Steelix', 'Blissey'].map((species) => setOf(species, ['Splash']))
  const { game } = startedBattle({ p1: [beamer, setOf('Skarmory', ['Roost'])], p2: foes })
  game.battle.choose('p1', 'move 2')
  game.battle.choose('p2', 'move 1')
  game.battle.sendUpdates()
  const { request: next } = game.live.p1
  const held = ['Dragonite', 'Skarmory']

  it('answers any move pick with the recharge', () => {
    if (next?.requestType !== 'move') throw new Error('p1 has no move to pick')
    expect(next.active[0]?.moves.map(({ id }) => id)).toEqual(['recharge'])
    for (const name of ['Roost', 'Hyper Beam', 'Outrage', 'Struggle']) {
      const given = answer(next, move(name), held)
      expect(given, name).toEqual({ choice: `move 1|${String(next.rqid)}` })
    }
    expect(answer(next, { kind: 'switch', slot: 1, place: 0 }, held)).toEqual(refused('trapped'))
    expect(game.battle.choose('p1', 'move 1')).toBe(true)
  })
})

describe('liveReady', () => {
  const { game } = startedBattle(LIVE_TEAMS)
  const seen = game.seen.p1

  it('waits for turn 1, the player and a request for a move', () => {
    const last = seen.at(-1) ?? NO_BATTLE
    expect(liveReady(last)).toBe(true)
    expect(liveReady({ ...last, player: undefined })).toBe(false)
    expect(liveReady({ ...last, request: undefined })).toBe(false)
    const before = seen.find(({ log }) => log.includes('|start'))
    expect(before && liveReady(before)).toBe(false)
  })
})

describe('nearParty', () => {
  // Scene: the player sent in Ferrothorn on turn 1: the game swaps it to the front, as Showdown's
  // request does.
  it("follows each send-in of the player's side from the start's order", () => {
    const { game, script, request: first } = startedBattle(LIVE_TEAMS)
    const start = liveStart(script, first, REPLAY_NUMBERS, 'battle-gen5-1')
    const before = nearParty(script, start)
    expect(before.slots).toEqual([0, 1, 2, 3, 4, 5])
    game.battle.choose('p1', 'switch 2')
    game.battle.choose('p2', 'move 1')
    game.battle.sendUpdates()
    const after = nearParty(buildBattleScript(game.live.p1.log, 'p1'), start)
    expect(after.slots).toEqual([1, 0, 2, 3, 4, 5])
    expect(after.species.slice(0, 2)).toEqual([before.species[1], before.species[0]])
    const now = game.live.p1.request
    const species = now?.side?.pokemon.map(({ speciesForme }) => baseSpecie(speciesForme).name)
    expect(species).toEqual(after.species)
  })
})
