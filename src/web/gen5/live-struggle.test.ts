// A Pokémon without PP, and a Choice lock over Magic Room and Embargo (#262), in battles of
// @pkmn/sim: what Black 2's menu leaves to select, and what the page sends. Every number of the game
// is invented.
import { describe, expect, it } from 'vitest'

import { LiveGame, setOf } from '../../gen5/backend/live-testing'
import { gen5Move, nameOfNumber } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { liveAnswer } from '../../gen5/live-round'
import { CopyBattle } from './live-copies-testing'
import { LiveFollow } from './live-follow'

const EVS = { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const bulky = (species: string, moves: readonly string[], more: object = {}) =>
  setOf(species, moves, { ability: 'Natural Cure', evs: EVS, ...more })
const scarfed = (moves: readonly string[]) => bulky('Mew', moves, { item: 'Choice Scarf' })
const prankster = (...moves: string[]) => bulky('Starmie', moves, { ability: 'Prankster' })

const MOVES = ['Psychic', 'Surf', 'Splash', 'Soft-Boiled']
const BLISSEY = bulky('Blissey', ['Splash', 'Soft-Boiled', 'Seismic Toss', 'Recover'])
const STARMIE = bulky('Starmie', ['Splash'], { ability: 'Pressure' })

/** Leaves the move at `slot` of the player's Pokémon in place with `pp`. */
function leave({ game }: CopyBattle, slot: number, pp = 1): void {
  const move = game.battle.sides[0].active[0]?.moveSlots[slot]
  if (move === undefined) throw new Error('no such move')
  move.pp = pp
}

/** The menu's moves by name: their PP, or what bars them. */
function menu(battle: CopyBattle): Record<string, number | string> {
  const model = battle.menu.open()
  const bars = model.barsAt(0)
  return Object.fromEntries(
    model
      .menuAt(0)
      .map(({ move, pp }) => [nameOfNumber('move', move) ?? '?', bars.get(move) ?? pp] as const),
  )
}

/** The moves that the menu of `menu` lets the player select. */
const selectable = (shown: Record<string, number | string>) =>
  Object.keys(shown).filter((move) => typeof shown[move] === 'number' && shown[move] > 0)

/** What the page sends for the game's own Struggle. */
function struggles({ follow }: CopyBattle): string {
  const { request } = follow.battle
  if (request === undefined) throw new Error('no open request')
  const picks = [{ kind: 'move', move: gen5Move('Struggle') }] as const
  const answer = liveAnswer(request, picks, follow.side(NUMBERS))
  return 'choice' in answer ? (answer.choice.split('|')[0] ?? '') : answer.reason
}

const lockSent = ({ menu: { locks } }: CopyBattle) =>
  locks.map(({ command }) => command.replace(/^SC_OP_|_CONDITION$/g, ''))

describe('a holder of a Choice Scarf without PP', () => {
  it.each([
    ['on its very first move', []],
    ['at a later menu', ['move 1']],
  ])('has nothing to select and struggles, %s', (_, before) => {
    const battle = new CopyBattle({ p1: [scarfed(MOVES), BLISSEY], p2: [STARMIE] }, NUMBERS)
    menu(battle)
    for (const choice of before) {
      battle.turn(choice)
      menu(battle)
    }
    leave(battle, 0)
    battle.turn('move 1')
    const shown = menu(battle)
    expect(shown.Psychic).toBe(0)
    expect(selectable(shown)).toEqual([])
    expect(struggles(battle)).toBe('move 1')
  })

  // Scene: the holder leaves and comes back with its move still dry.
  it('is open again after a switch, the dry move at 0', () => {
    const battle = new CopyBattle({ p1: [scarfed(MOVES), BLISSEY], p2: [STARMIE] }, NUMBERS)
    menu(battle)
    leave(battle, 0)
    battle.turn('move 1')
    menu(battle)
    battle.turn('switch 2')
    menu(battle)
    battle.turn('switch 2')
    const shown = menu(battle)
    expect(shown.Psychic).toBe(0)
    expect(selectable(shown)).toEqual(['Surf', 'Splash', 'Soft-Boiled'])
  })
})

describe('a Pokémon without a Choice item and without PP', () => {
  const MEW = bulky('Mew', ['Psychic'])

  it('has its move at 0, with no lock', () => {
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [STARMIE] }, NUMBERS)
    menu(battle)
    leave(battle, 0)
    battle.turn('move 1')
    expect(menu(battle)).toEqual({ Psychic: 0 })
    expect(lockSent(battle)).toEqual([])
  })

  // Scene: the request lists Struggle for the bar, and the move has its PP.
  it.each([['Torment'], ['Disable']])('keeps the PP where %s bars its move', (move) => {
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [prankster('Splash', move)] }, NUMBERS)
    menu(battle)
    battle.turn('move 1')
    menu(battle)
    battle.turn('move 1', 'move 2')
    expect(menu(battle)).toEqual({ Psychic: move })
  })
})

// Scene: Torment or Disable stands on the holder as its move runs dry.
describe('a bar beside a move without PP', () => {
  const tormentor = prankster('Splash', 'Torment')

  /** The PP that the menu holds of `move`, barred or not. */
  const ppOf = (battle: CopyBattle, move: string) =>
    battle.shown().find((one) => one.move === gen5Move(move))?.pp

  // Torment bars the move at the first Struggle menu, and Struggle at the next.
  it('empties a tormented holder’s move at the second Struggle menu', () => {
    const battle = new CopyBattle({ p1: [scarfed(MOVES), BLISSEY], p2: [tormentor] }, NUMBERS)
    menu(battle)
    leave(battle, 0)
    battle.turn('move 1', 'move 2')
    expect(menu(battle).Psychic).toBe('Torment')
    expect(selectable(menu(battle))).toEqual([])
    battle.turn('move 1', 'move 1')
    expect(menu(battle).Psychic).toBe(0)
    expect(selectable(menu(battle))).toEqual([])
    expect(struggles(battle)).toBe('move 1')
  })

  it('keeps the PP of a locked move that Torment alone bars', () => {
    const battle = new CopyBattle({ p1: [scarfed(MOVES), BLISSEY], p2: [tormentor] }, NUMBERS)
    menu(battle)
    battle.turn('move 1', 'move 2')
    expect(menu(battle).Psychic).toBe('Torment')
    expect(ppOf(battle, 'Psychic')).toBeGreaterThan(0)
    battle.turn('move 1', 'move 1')
    expect(selectable(menu(battle))).toEqual(['Psychic'])
  })

  it('empties the dry move where Disable stands on another one', () => {
    const mew = bulky('Mew', ['Psychic', 'Surf'])
    const foe = prankster('Splash', 'Disable')
    const battle = new CopyBattle({ p1: [mew, BLISSEY], p2: [foe] }, NUMBERS)
    menu(battle)
    battle.turn('move 2', 'move 1')
    menu(battle)
    leave(battle, 0)
    battle.turn('move 1', 'move 2')
    expect(menu(battle)).toEqual({ Psychic: 0, Surf: 'Disable' })
  })
})

describe('a lock over an item that rested', () => {
  // Scene: the holder is locked into Splash, uses Surf in the room, and the room ends.
  it.each([['Magic Room'], ['Embargo']])('stands on the first move again after %s', (move) => {
    const foe = prankster('Splash', move)
    const battle = new CopyBattle({ p1: [scarfed(MOVES), BLISSEY], p2: [foe] }, NUMBERS)
    menu(battle)
    battle.turn('move 3', 'move 1')
    menu(battle)
    battle.turn('move 3', 'move 2')
    const allOpen = () => {
      const { request } = battle.follow.battle
      const moves = request?.requestType === 'move' ? request.active[0]?.moves : undefined
      return moves?.every((one) => !('disabled' in one && one.disabled)) === true
    }
    let turns = 0
    for (; allOpen() && turns < 8; turns += 1) {
      menu(battle)
      battle.turn('move 2', 'move 1')
    }
    expect(turns).toBeGreaterThan(0)
    expect(selectable(menu(battle))).toEqual(['Splash'])
  })

  // Scene: the holder only ever moved in the room, and then the foe taunts it.
  it('is none for moves in Magic Room alone, also under Taunt', () => {
    const mew = scarfed(['Surf', 'Splash', 'Soft-Boiled'])
    const foe = prankster('Splash', 'Magic Room', 'Taunt')
    const battle = new CopyBattle({ p1: [BLISSEY, mew], p2: [foe] }, NUMBERS)
    for (const [mine, theirs] of [
      ['move 1', 'move 2'],
      ['switch 2', 'move 1'],
      ['move 2', 'move 1'],
      ['move 2', 'move 1'],
      ['move 2', 'move 1'],
      ['move 2', 'move 3'],
    ]) {
      menu(battle)
      battle.turn(mine ?? '', theirs)
    }
    expect(menu(battle)).toMatchObject({ Splash: 'Taunt', 'Soft-Boiled': 'Taunt' })
    expect(menu(battle).Surf).toBeGreaterThan(0)
    expect(lockSent(battle)).toEqual([])
  })
})

describe('a page that comes at a later turn to a locked holder', () => {
  // Scene: the Showdown tab reloads in turn 2.
  it('sends the lock with that turn’s menu, none with the first', () => {
    const game = new LiveGame({ p1: [scarfed(MOVES), BLISSEY], p2: [STARMIE] })
    for (const choice of ['team 1', 'move 1']) {
      game.battle.choose('p1', choice)
      game.battle.choose('p2', choice === 'team 1' ? choice : 'move 1')
      game.battle.sendUpdates()
    }
    const follow = new LiveFollow()
    follow.rejoin('battle-gen5customgame-1', game.live.p1)
    follow.follow(NUMBERS)
    follow.take()
    expect(follow.lockCommands(NUMBERS, follow.first?.request)).toEqual([])
    expect(follow.lockCommands(NUMBERS, follow.battle.request)).toHaveLength(1)
  })
})
