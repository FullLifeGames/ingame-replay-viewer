import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from '../src/live/battle.ts'
import { member, requestLine } from '../src/live/testing.ts'
import {
  DOUBLE_BACK,
  type DoubleGame,
  doubleKeys,
  doubleTaps,
  plateOf,
} from './gen5-live-double.ts'
import { doubleOptions, gameOfDouble } from './gen5-live-double-game.ts'

const shown = (id: string, target: string) => ({ move: id, id, pp: 8, maxpp: 8, target })
const MOVES = [
  shown('outrage', 'randomNormal'),
  shown('earthquake', 'allAdjacent'),
  shown('helpinghand', 'adjacentAlly'),
  shown('protect', 'self'),
]
const NAMES = ['Garchomp', 'Zapdos', 'Heatran', 'Latias', 'Skarmory', 'Scizor']
const party = (...down: string[]) =>
  NAMES.map((name, at) =>
    member(name, {
      active: at < 2,
      moves: ['outrage', 'earthquake', 'helpinghand', 'protect'],
      ...(down.includes(name) ? { condition: '0 fnt' } : {}),
    }),
  )

function requestOf(fields: object, team = party()): Protocol.Request {
  const { request } = receive(NO_BATTLE, requestLine(fields, team))
  if (request === undefined) throw new Error('no request is open')
  return request
}

const TURN = { active: [{ moves: MOVES }, { moves: MOVES }] }
const text = (keys: readonly string[]) => keys.join(' ')
const names = (taps: readonly { name: string }[]) => taps.map(({ name }) => name).join(' ')

// Scene: the live run's player presses Black 2's double menus, which ask for each Pokémon in turn.
describe('the double’s plates', () => {
  it('counts the target screen’s four plates, the foe’s row mirrored', () => {
    expect([1, 2, -1, -2].map(plateOf)).toEqual([1, 0, 2, 3])
    expect(plateOf(undefined)).toBe(0)
  })
})

describe('doubleKeys', () => {
  it('presses a move, then its target, for each Pokémon in turn', () => {
    const game: DoubleGame = {
      asks: false,
      places: [
        { kind: 'move', place: 0, plate: 1 },
        { kind: 'move', place: 3, plate: 3 },
      ],
    }
    expect(text(doubleKeys('turn', game))).toBe(
      'X Up A X Up Up Left A X Up Up Left Right A ' +
        'X Up A X Up Up Left Down Right A X Up Up Left Down Right A',
    )
  })

  it('presses a switch beside a move, and nothing for a Pokémon that passes', () => {
    const game: DoubleGame = {
      asks: false,
      places: [
        { kind: 'switch', slot: 3, at: 0 },
        { kind: 'move', place: 1, plate: 0 },
      ],
    }
    expect(text(doubleKeys('turn', game))).toBe(
      'X Up Right A Down Right A A X Up A X Up Up Left Right A X Up Up Left A',
    )
    const one: DoubleGame = { asks: false, places: [{ kind: 'switch', slot: 2, at: 1 }] }
    expect(text(doubleKeys('turn', one))).toBe('X Up Right A Down A A')
  })

  it('presses one forced list as a single’s', () => {
    const game: DoubleGame = { asks: false, places: [{ kind: 'switch', slot: 4, at: 1 }] }
    expect(text(doubleKeys('fainted', game))).toBe('Down Down A A')
  })

  it('presses a forced pair: the first pick and its place, then the second pick', () => {
    const game: DoubleGame = {
      asks: true,
      places: [
        { kind: 'switch', slot: 2, at: 0 },
        { kind: 'switch', slot: 3, at: 1 },
      ],
    }
    // From slot 2 the left place is Up; the cursor stands on the filled place, and slot 3 is Down Right.
    expect(text(doubleKeys('fainted', game))).toBe('Down A A Up A Down Right A A')
    const right: DoubleGame = { asks: true, places: [{ kind: 'switch', slot: 3, at: 1 }] }
    expect(text(doubleKeys('midTurn', right))).toBe('Down Right A A Up A')
    const left: DoubleGame = { asks: true, places: [{ kind: 'switch', slot: 3, at: 0 }] }
    expect(text(doubleKeys('fainted', left))).toBe('Down Right A A Up Left A')
  })

  it('goes back far enough from the deepest page', () => {
    expect(DOUBLE_BACK).toHaveLength(8)
  })
})

describe('doubleTaps', () => {
  it('taps FIGHT, the move and the plate, or POKÉMON, the slot and SHIFT', () => {
    const game: DoubleGame = {
      asks: false,
      places: [
        { kind: 'move', place: 2, plate: 3 },
        { kind: 'switch', slot: 4, at: 1 },
      ],
    }
    expect(names(doubleTaps('turn', game))).toBe('FIGHT move3 plate4 POKEMON slot5 SHIFT')
  })

  it('taps a forced pair’s picks, and the place after the first', () => {
    const game: DoubleGame = {
      asks: true,
      places: [
        { kind: 'switch', slot: 2, at: 1 },
        { kind: 'switch', slot: 3, at: 0 },
      ],
    }
    expect(names(doubleTaps('fainted', game))).toBe('slot3 SHIFT slot2 slot4 SHIFT')
  })
})

describe('gameOfDouble', () => {
  it('leads each pick to the game’s move place and target plate', () => {
    const request = requestOf(TURN)
    const picks = [
      { kind: 'move', slot: 1 },
      { kind: 'move', slot: 2, target: -1 },
    ] as const
    expect(gameOfDouble(request, picks)).toEqual({
      asks: false,
      places: [
        { kind: 'move', place: 1, plate: 0 },
        { kind: 'move', place: 2, plate: 2 },
      ],
    })
  })

  it('asks for a place at a forced pair alone', () => {
    const forced = requestOf({ forceSwitch: [true, true] }, party('Garchomp', 'Zapdos'))
    const picks = [
      { kind: 'switch', slot: 2 },
      { kind: 'switch', slot: 3 },
    ] as const
    expect(gameOfDouble(forced, picks).asks).toBe(true)
    const mid = requestOf({ forceSwitch: [true, false] }, party('Garchomp'))
    expect(gameOfDouble(mid, [{ kind: 'switch', slot: 2 }, { kind: 'pass' }])).toEqual({
      asks: false,
      places: [{ kind: 'switch', slot: 2, at: 0 }],
    })
  })
})

describe('doubleOptions', () => {
  it('lists every answer a double’s request takes with the game’s keys that lead to it', () => {
    const options = doubleOptions(requestOf(TURN))
    expect(options.length).toBeGreaterThan(50)
    const choices = options.map(({ choice }) => choice)
    expect(new Set(choices).size).toBe(choices.length)
    expect(choices).toContain('move 3 -2, move 2')
    for (const { game, picks } of options) {
      expect(game.places.length).toBe(picks.filter(({ kind }) => kind !== 'pass').length)
    }
  })
})
