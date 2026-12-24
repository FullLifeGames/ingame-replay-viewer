// The Choice lock in Black 2's menu (#241) in battles of @pkmn/sim: what the menu bars, and what the
// page sends for it. Every number of the game is invented.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { gen5Move, nameOfNumber } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { liveAnswer } from '../../gen5/live-round'
import { CopyBattle } from './live-copies-testing'

const EVS = { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const bulky = (species: string, moves: readonly string[], more: object = {}) =>
  setOf(species, moves, { ability: 'Natural Cure', evs: EVS, ...more })
const scarfed = (species: string, moves: readonly string[], more: object = {}) =>
  bulky(species, moves, { item: 'Choice Scarf', ...more })

const MOVES = ['Psychic', 'Surf', 'Splash', 'Soft-Boiled']
const MEW = scarfed('Mew', MOVES)
const BLISSEY = bulky('Blissey', ['Splash', 'Soft-Boiled', 'Seismic Toss', 'Recover'])
const STARMIE = bulky('Starmie', ['Recover', 'Surf', 'Splash', 'Outrage'])
const foe = (...moves: string[]) => bulky('Starmie', moves, { ability: 'Pressure' })
const prankster = (moves: readonly string[], more: object = {}) =>
  bulky('Starmie', moves, { ability: 'Prankster', ...more })

/** The bar on each move of the player's menu at `place`, by name, after the page's commands. */
function bars(battle: CopyBattle, place = 0): Record<string, string> {
  return Object.fromEntries(
    [...battle.menu.open().barsAt(place)].map(([move, bar]) => [
      nameOfNumber('move', move) ?? '?',
      bar ?? 'open',
    ]),
  )
}

/** The page's commands for the lock before the menu that `bars` opened last. */
const sent = (battle: CopyBattle) =>
  battle.menu.locks.map(({ command }) => command.replace(/^SC_OP_|_CONDITION$/g, ''))

/** Every move of `moves` open but the rest of them barred by the lock into `locked`. */
const lockedInto = (locked: string, moves: readonly string[] = MOVES) =>
  Object.fromEntries(moves.map((move) => [move, move === locked ? 'open' : 'Choice']))
const open = (moves: readonly string[] = MOVES) =>
  Object.fromEntries(moves.map((move) => [move, 'open']))

describe('a Scarfed Mew', () => {
  // Scene: Mew comes out, picks Psychic, and picks it again a turn later.
  it('is locked into its move from the second menu on', () => {
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [STARMIE] }, NUMBERS)
    expect(bars(battle)).toEqual(open())
    expect(sent(battle)).toEqual([])
    battle.turn('move 1', 'move 3')
    expect(bars(battle)).toEqual(lockedInto('Psychic'))
    expect(sent(battle)).toEqual(['SET'])
    expect(battle.pick('Surf').choice).toBe('disabled')
    expect(battle.pick('Psychic')).toEqual({ bar: undefined, choice: 'move 1' })
    battle.turn('move 1', 'move 3')
    expect(bars(battle)).toEqual(lockedInto('Psychic'))
    expect(sent(battle)).toEqual([])
  })

  // Scene: Mew leaves and comes back.
  it('starts open after a switch, and is locked again by its next move', () => {
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [STARMIE] }, NUMBERS)
    bars(battle)
    battle.turn('move 1', 'move 3')
    bars(battle)
    battle.turn('switch 2', 'move 3')
    expect(bars(battle)).toEqual(open(BLISSEY.moves))
    expect(sent(battle)).toEqual([])
    battle.turn('switch 2', 'move 3')
    expect(bars(battle)).toEqual(open())
    expect(sent(battle)).toEqual([])
    battle.turn('move 2', 'move 3')
    expect(bars(battle)).toEqual(lockedInto('Surf'))
    expect(sent(battle)).toEqual(['SET'])
  })

  // Scene: Transform locks nothing, since Mew no longer knows it; the copied move it uses next does.
  it('is locked into a copied move, and not into Transform', () => {
    const mew = scarfed('Mew', ['Transform', 'Splash', 'Memento', 'Soft-Boiled'])
    const battle = new CopyBattle({ p1: [mew, BLISSEY], p2: [STARMIE] }, NUMBERS)
    battle.turn('move 1', 'move 3')
    expect(bars(battle)).toEqual(open(STARMIE.moves))
    expect(sent(battle)).toEqual([])
    battle.turn('move 2', 'move 3')
    expect(bars(battle)).toEqual(lockedInto('Surf', STARMIE.moves))
    expect(battle.pick('Recover').choice).toBe('disabled')
    expect(battle.pick('Surf').choice).toBe('move 2')
  })

  // Scene: Mew has not moved yet when the foe taunts it: the game must say Taunt's words.
  it('gets no lock under Taunt before it moved', () => {
    const taunter = prankster(['Taunt', 'Splash'])
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [taunter] }, NUMBERS)
    battle.turn('move 3', 'move 1')
    expect(bars(battle)).toMatchObject({ Splash: 'Taunt', 'Soft-Boiled': 'Taunt', Surf: 'open' })
    expect(sent(battle)).toEqual([])
  })

  // Scene: the foe takes the Scarf after Mew used Psychic.
  it.each([['Knock Off'], ['Trick'], ['Switcheroo']])('loses the lock as %s takes it', (move) => {
    const taker = prankster(['Splash', move], { item: 'Leftovers' })
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [taker] }, NUMBERS)
    battle.turn('move 1', 'move 1')
    expect(bars(battle)).toEqual(lockedInto('Psychic'))
    battle.turn('move 1', 'move 2')
    expect(bars(battle)).toEqual(open())
    expect(sent(battle)).toEqual(['CURE_MOVE'])
  })

  // Scene: Mew is locked into Splash and the foe taunts it, so the request lists Struggle alone.
  it('keeps its lock while every move is barred', () => {
    const taunter = prankster(['Splash', 'Taunt'])
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [taunter] }, NUMBERS)
    battle.turn('move 3', 'move 1')
    bars(battle)
    battle.turn('move 3', 'move 2')
    expect(Object.values(bars(battle))).not.toContain('open')
    expect(sent(battle)).toEqual([])
    const { request } = battle.follow.battle
    const struggle = [{ kind: 'move', move: gen5Move('Struggle') }] as const
    expect(request && liveAnswer(request, struggle, battle.follow.side(NUMBERS))).toMatchObject({
      choice: expect.stringMatching(/^move 1\|/) as string,
    })
  })

  // Scene: the foe's Encore holds Mew to the move it is locked into already.
  it('keeps one lock under Encore', () => {
    const encorer = prankster(['Splash', 'Encore'])
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [encorer] }, NUMBERS)
    battle.turn('move 1', 'move 1')
    bars(battle)
    battle.turn('move 1', 'move 2')
    expect(bars(battle)).toEqual(lockedInto('Psychic'))
    expect(sent(battle)).toEqual([])
    expect(battle.pick('Psychic').choice).toBe('move 1')
  })

  // Scene: with Klutz the item does nothing, and Showdown offers every move.
  it('gets no lock with Klutz', () => {
    const klutz = scarfed('Mew', MOVES, { ability: 'Klutz' })
    const battle = new CopyBattle({ p1: [klutz, BLISSEY], p2: [STARMIE] }, NUMBERS)
    battle.turn('move 1', 'move 3')
    expect(bars(battle)).toEqual(open())
    expect(sent(battle)).toEqual([])
  })

  // Scene: under Embargo or Magic Room the item rests for some turns, then locks again.
  it.each([['Embargo'], ['Magic Room']])('has no lock while %s stands', (move) => {
    const setter = prankster(['Splash', move])
    const battle = new CopyBattle({ p1: [MEW, BLISSEY], p2: [setter] }, NUMBERS)
    battle.turn('move 3', 'move 1')
    bars(battle)
    battle.turn('move 3', 'move 2')
    expect(bars(battle)).toEqual(open())
    expect(sent(battle)).toEqual(['CURE_MOVE'])
    for (let turns = 0; turns < 6; turns += 1) battle.turn('move 3', 'move 1')
    expect(bars(battle)).toEqual(lockedInto('Splash'))
    expect(sent(battle)).toEqual(['SET'])
  })
})

// Scene: a Ditto with a Scarf and Imposter, the most common Scarf holder that copies.
describe('a Scarfed Ditto', () => {
  it('is locked into the copied move it used', () => {
    const ditto = scarfed('Ditto', ['Transform'], { ability: 'Imposter' })
    const battle = new CopyBattle({ p1: [ditto, BLISSEY], p2: [foe(...STARMIE.moves)] }, NUMBERS)
    expect(bars(battle)).toEqual(open(STARMIE.moves))
    expect(sent(battle)).toEqual([])
    battle.turn('move 2', 'move 3')
    expect(bars(battle)).toEqual(lockedInto('Surf', STARMIE.moves))
    expect(battle.pick('Surf').choice).toBe('move 2')
  })
})

describe('the lock in a double', () => {
  const DOUBLE = 'gen5doublescustomgame'

  it.each([
    ['left', [MEW, BLISSEY], 0],
    ['right', [BLISSEY, MEW], 1],
  ])('holds the Mew at the %s place alone', (_, near, place) => {
    const battle = new CopyBattle({ p1: near, p2: [STARMIE, foe('Splash')] }, NUMBERS, {
      format: DOUBLE,
    })
    bars(battle)
    const each = place === 0 ? 'move 1 1, move 1' : 'move 1, move 1 1'
    battle.turn(each, 'move 3, move 1')
    expect(bars(battle, place)).toEqual(lockedInto('Psychic'))
    expect(sent(battle)).toEqual(['SET'])
    expect(bars(battle, 1 - place)).toEqual(open(BLISSEY.moves))
  })
})
