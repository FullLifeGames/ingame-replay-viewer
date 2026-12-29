// The words on a barred move and the PP under Struggle in Black 2's menu (#272), in battles of
// @pkmn/sim: the lock's words only where the holder is locked, and a move at 0 PP only where
// nothing bars it. Every number of the game is invented.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { nameOfNumber } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { CopyBattle } from './live-copies-testing'

const EVS = { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 }
const set = (species: string, moves: readonly string[], more: object = {}) =>
  setOf(species, moves, { ability: 'Natural Cure', evs: EVS, ...more })
const prankster = (...moves: string[]) => set('Sableye', moves, { ability: 'Prankster' })
const mew = (moves: readonly string[], item = 'Choice Scarf') => set('Mew', moves, { item })

const MOVES = ['Psychic', 'Splash', 'Soft-Boiled', 'Toxic']
const BLISSEY = set('Blissey', ['Splash', 'Seismic Toss', 'Soft-Boiled', 'Toxic'])
const STILL = ['Splash', 'Soft-Boiled']
const DOUBLE = { format: 'gen5doublescustomgame' }

type Turn = readonly [string, string]

/** Plays `turns`, with the page's menu before each, as a page does. */
function play(battle: CopyBattle, turns: readonly Turn[]): CopyBattle {
  for (const [near, far] of turns) {
    battle.menu.open()
    battle.turn(near, far)
  }
  return battle
}

/** The menu's moves at `place` by name: their PP and what bars them. */
function menu(battle: CopyBattle, place = 0): Record<string, string> {
  const model = battle.menu.open()
  const bars = model.barsAt(place)
  return Object.fromEntries(
    model
      .menuAt(place)
      .map(({ move, pp }) => [
        nameOfNumber('move', move) ?? '?',
        `${String(pp)} ${bars.get(move) ?? 'open'}`,
      ]),
  )
}

/** The bar of each move of `menu`. */
const bars = (shown: Record<string, string>) =>
  Object.fromEntries(Object.entries(shown).map(([move, one]) => [move, one.replace(/^\d+ /, '')]))

/** The PP of each move of `menu`. */
const pps = (shown: Record<string, string>) =>
  Object.fromEntries(Object.entries(shown).map(([move, one]) => [move, parseInt(one, 10)]))

const commands = ({ menu: { locks } }: CopyBattle) =>
  locks.map(({ command }) => command.replace(/^SC_OP_|_CONDITION$/g, ''))

/** What bars the moves of `moves`: `open` for the first, `bar` for the rest. */
const barred = (bar: string, moves: readonly string[] = MOVES) =>
  Object.fromEntries(moves.map((move, i) => [move, i === 0 ? 'open' : bar]))

describe('the words on a move that the lock and another bar could explain', () => {
  // Scene: Mew uses Psychic in Magic Room, the room ends by a second one, and Taunt stops Splash.
  it('are the Taunt’s for a holder that only moved under Magic Room', () => {
    const foe = prankster('Magic Room', 'Splash', 'Taunt')
    const battle = new CopyBattle({ p1: [BLISSEY, mew(MOVES)], p2: [foe] }, NUMBERS)
    play(battle, [
      ['move 1', 'move 1'],
      ['switch 2', 'move 2'],
      ['move 1', 'move 1'],
      ['move 2', 'move 3'],
    ])
    expect(bars(menu(battle))).toEqual(barred('Taunt'))
    expect(commands(battle)).toEqual([])
    play(battle, [['move 1', 'move 2']])
    expect(bars(menu(battle))).toEqual(barred('Choice'))
    expect(commands(battle)).toEqual(['SET'])
  })

  // Scene: one foe tricks a Scarf onto Mew after its Psychic; next turn the other taunts it first.
  it('are the Taunt’s in a double for a Scarf that came after the move', () => {
    const trick = set('Slowbro', ['Trick', 'Splash'], { item: 'Choice Scarf' })
    const teams = {
      p1: [mew(MOVES, 'Leftovers'), BLISSEY],
      p2: [trick, prankster('Taunt', 'Splash')],
    }
    const battle = new CopyBattle(teams, NUMBERS, DOUBLE)
    play(battle, [
      ['move 1 1, move 1', 'move 1 1, move 2'],
      ['move 2, move 1', 'move 2, move 1 1'],
    ])
    expect(bars(menu(battle))).toEqual(barred('Taunt'))
    play(battle, [['move 1 1, move 1', 'move 2, move 2']])
    expect(bars(menu(battle))).toEqual(barred('Choice'))
  })

  it('are the Scarf’s for a holder that is locked and taunted', () => {
    const battle = new CopyBattle(
      { p1: [mew(MOVES), BLISSEY], p2: [prankster('Taunt', 'Splash')] },
      NUMBERS,
    )
    play(battle, [
      ['move 1', 'move 2'],
      ['move 1', 'move 1'],
    ])
    expect(bars(menu(battle))).toEqual(barred('Choice'))
  })

  it('are the Scarf’s for a lock from before Magic Room', () => {
    const foe = prankster('Magic Room', 'Splash', 'Taunt')
    const battle = new CopyBattle({ p1: [mew(MOVES), BLISSEY], p2: [foe] }, NUMBERS)
    play(battle, [
      ['move 1', 'move 2'],
      ['move 1', 'move 1'],
      ['move 1', 'move 1'],
      ['move 1', 'move 3'],
    ])
    expect(bars(menu(battle))).toEqual(barred('Choice'))
  })
})

describe('the last picked move where the list holds Struggle alone', () => {
  it.each([
    { bar: 'Taunt', moves: STILL, move: 'Splash', pp: 63 },
    { bar: 'Gravity', moves: ['Splash', 'Bounce'], move: 'Splash', pp: 63 },
    { bar: 'Heal Block', moves: ['Recover', 'Soft-Boiled'], move: 'Recover', pp: 15 },
  ])('keeps its PP under $bar', ({ bar, moves, move, pp }) => {
    const near = [mew(moves, 'Leftovers'), BLISSEY]
    const battle = new CopyBattle({ p1: near, p2: [prankster(bar, 'Splash')] }, NUMBERS)
    play(battle, [
      ['move 1', 'move 2'],
      ['move 1', 'move 1'],
    ])
    const shown = menu(battle)
    expect(pps(shown)[move]).toBe(pp)
    expect(Object.values(bars(shown))).toEqual([bar, bar])
  })

  // Scene: the left place of a double, against a foe's Imprison whose moves the log showed.
  it('keeps its PP under a foe’s Imprison', () => {
    const foe = prankster('Imprison', 'Splash', 'Soft-Boiled')
    const near = [mew(STILL, 'Leftovers'), BLISSEY]
    const battle = new CopyBattle({ p1: near, p2: [foe, prankster('Splash')] }, NUMBERS, DOUBLE)
    play(battle, [
      ['move 1, move 1', 'move 2, move 1'],
      ['move 2, move 1', 'move 3, move 1'],
      ['move 1, move 1', 'move 1, move 1'],
    ])
    expect(menu(battle)).toEqual({ Splash: '63 Imprison', 'Soft-Boiled': '15 Imprison' })
  })

  it('keeps its PP under Taunt where the holder is locked into it', () => {
    const battle = new CopyBattle(
      { p1: [mew(MOVES), BLISSEY], p2: [prankster('Taunt', 'Splash')] },
      NUMBERS,
    )
    play(battle, [
      ['move 2', 'move 2'],
      ['move 2', 'move 1'],
    ])
    expect(menu(battle).Splash).toBe('63 Taunt')
  })

  it('keeps its PP under Taunt where Encore holds it', () => {
    const foe = prankster('Encore', 'Taunt', 'Splash')
    const near = [mew(['Splash', 'Psychic'], 'Leftovers'), BLISSEY]
    const battle = new CopyBattle({ p1: near, p2: [foe] }, NUMBERS)
    play(battle, [
      ['move 1', 'move 3'],
      ['move 1', 'move 1'],
      ['move 1', 'move 2'],
    ])
    expect(menu(battle)).toEqual({ Splash: '62 Taunt', Psychic: '16 Encore' })
  })

  it('keeps its PP at the right place of a double', () => {
    const near = [BLISSEY, mew(STILL, 'Leftovers')]
    const foes = [prankster('Taunt', 'Splash'), prankster('Splash')]
    const battle = new CopyBattle({ p1: near, p2: foes }, NUMBERS, DOUBLE)
    play(battle, [
      ['move 1, move 1', 'move 2, move 1'],
      ['move 1, move 1', 'move 1 2, move 1'],
    ])
    expect(menu(battle, 1)).toEqual({ Splash: '63 Taunt', 'Soft-Boiled': '16 Taunt' })
  })

  it('goes to 0 where it is dry and nothing bars it', () => {
    const near = [mew(['Psychic', 'Splash'], 'Leftovers'), BLISSEY]
    const battle = new CopyBattle({ p1: near, p2: [prankster('Splash', 'Taunt')] }, NUMBERS)
    play(battle, [['move 1', 'move 1']])
    const psychic = battle.game.battle.sides[0].active[0]?.moveSlots[0]
    if (psychic === undefined) throw new Error('no Psychic')
    psychic.pp = 1
    play(battle, [['move 1', 'move 2']])
    expect(menu(battle)).toEqual({ Psychic: '0 open', Splash: '64 Taunt' })
  })
})

describe('the copied moves where the list holds Struggle alone', () => {
  it('all keep their PP under Taunt', () => {
    const foe = prankster('Taunt', 'Splash', 'Recover')
    const near = [mew(['Transform'], 'Leftovers'), BLISSEY]
    const battle = new CopyBattle({ p1: near, p2: [foe] }, NUMBERS)
    play(battle, [
      ['move 1', 'move 2'],
      ['move 2', 'move 2'],
      ['move 2', 'move 1'],
    ])
    expect(menu(battle)).toEqual({ Taunt: '5 Taunt', Splash: '4 Taunt', Recover: '5 Taunt' })
  })

  // Scene: a Scarfed Ditto's copied move runs dry, and it is the one that Ditto is locked into.
  it('hold 0 on the locked one of a Scarfed Ditto alone', () => {
    const ditto = set('Ditto', ['Transform'], { item: 'Choice Scarf', ability: 'Imposter' })
    const foe = set('Snorlax', ['Splash', 'Rest'])
    const battle = new CopyBattle({ p1: [ditto, BLISSEY], p2: [foe] }, NUMBERS)
    const copied = battle.game.battle.sides[0].active[0]?.moveSlots[0]
    if (copied === undefined) throw new Error('no copied move')
    copied.pp = 1
    play(battle, [['move 1', 'move 1']])
    expect(pps(menu(battle))).toEqual({ Splash: 0, Rest: 5 })
  })
})

// Scene: a foe tricks the Scarf away and the other taunts Mew in the same turn.
describe('a lock whose item a Trick took away', () => {
  it('goes where the list holds Struggle alone', () => {
    const trick = set('Slowbro', ['Trick', 'Splash'], { item: 'Leftovers' })
    const foes = [trick, prankster('Taunt', 'Splash')]
    const battle = new CopyBattle({ p1: [mew(STILL), BLISSEY], p2: foes }, NUMBERS, DOUBLE)
    play(battle, [['move 1, move 1', 'move 2, move 2']])
    expect(bars(menu(battle))).toEqual({ Splash: 'open', 'Soft-Boiled': 'Choice' })
    play(battle, [['move 1, move 1', 'move 1 1, move 1 1']])
    expect(bars(menu(battle))).toEqual({ Splash: 'Taunt', 'Soft-Boiled': 'Taunt' })
    expect(commands(battle)).toEqual(['CURE_MOVE'])
  })
})

// Scene: Psychic runs dry, the holder uses Splash in Magic Room, and the room ends.
describe('a locked move without PP after a move in Magic Room', () => {
  it('stays the lock, not the move of the room', () => {
    const foe = prankster('Splash', 'Magic Room')
    const battle = new CopyBattle({ p1: [mew(MOVES), BLISSEY], p2: [foe] }, NUMBERS)
    const psychic = battle.game.battle.sides[0].active[0]?.moveSlots[0]
    if (psychic === undefined) throw new Error('no Psychic')
    psychic.pp = 1
    play(battle, [
      ['move 1', 'move 2'],
      ['move 2', 'move 2'],
    ])
    expect(menu(battle)).toEqual({
      Psychic: '0 open',
      Splash: '64 Choice',
      'Soft-Boiled': '16 Choice',
      Toxic: '16 Choice',
    })
  })
})
