import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from '../src/live/battle.ts'
import { member, requestLine } from '../src/live/testing.ts'
import { DOUBLE_BACK_KEYS, PAGE_BACK_KEYS } from '../src/gen5/live-grid.ts'
import {
  type DoubleGame,
  doubleKeys,
  doubleScreens,
  doubleTaps,
  eachScreen,
  keysLine,
  tapNote,
  targetKeys,
} from './gen5-live-double.ts'
import { doubleOptions, gameOfDouble } from './gen5-live-double-game.ts'

const shown = (id: string, target: string) => ({ move: id, id, pp: 8, maxpp: 8, target })
const MOVES = [
  shown('outrage', 'normal'),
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
describe('doubleKeys', () => {
  it('presses a move, then its target, for each Pokémon in turn', () => {
    const game: DoubleGame = {
      asks: false,
      places: [
        { kind: 'move', place: 0, plate: 1, offered: [0, 1, 3] },
        { kind: 'move', place: 3, plate: 3, offered: [0, 1, 3] },
      ],
    }
    expect(text(doubleKeys('turn', game))).toBe(
      'X Up A X Up Up Left A X Up Up Left Right A ' +
        'X Up A X Up Up Left Down Right A X Up Up Left Right Down A',
    )
  })

  it('presses a switch beside a move, and nothing for a Pokémon that passes', () => {
    const game: DoubleGame = {
      asks: false,
      places: [
        { kind: 'switch', slot: 3, at: 0 },
        { kind: 'move', place: 1, plate: 0, offered: [] },
      ],
    }
    expect(text(doubleKeys('turn', game))).toBe(
      'X Up Right A Down Right A A X Up A X Up Up Left Right A X Up Up Left A',
    )
    const one: DoubleGame = { asks: false, places: [{ kind: 'switch', slot: 2, at: 1 }] }
    expect(text(doubleKeys('turn', one))).toBe('X Up Right A Down A A')
  })

  // Scene: run 199-7-live-double-3 at t8: after a turn menu by taps the cursor of a party list was
  // hidden, and the first arrow only woke it, so the pick opened another Pokémon's page. X did not
  // wake it there. A forced list therefore goes by taps at every pick.
  it('gives a forced list no keys, and marks each of its screens as taps', () => {
    const one: DoubleGame = { asks: false, places: [{ kind: 'switch', slot: 4, at: 1 }] }
    expect(text(doubleKeys('fainted', one))).toBe('')
    const pair: DoubleGame = {
      asks: true,
      places: [
        { kind: 'switch', slot: 2, at: 0 },
        { kind: 'switch', slot: 3, at: 1 },
      ],
    }
    const screens = doubleScreens('fainted', pair)
    expect(screens.map(({ opens }) => opens)).toEqual(['page', 'place', 'done', 'page', 'done'])
    expect(screens.every(({ by, keys }) => by === 'taps' && keys.length === 0)).toBe(true)
    expect(tapNote(screens)).toContain('page, place, done, page, done')
    expect(keysLine('fainted', pair)).toBe('taps only (page, place, done, page, done)')
  })

  // Scene (#199): a tap another element covers ends the pick; no later screen is pressed.
  it('presses no screen after one whose press gave false', async () => {
    const pair: DoubleGame = {
      asks: true,
      places: [
        { kind: 'switch', slot: 2, at: 0 },
        { kind: 'switch', slot: 3, at: 1 },
      ],
    }
    const screens = doubleScreens('fainted', pair)
    const pressed: string[] = []
    const opened: string[] = []
    await eachScreen(
      screens,
      ({ opens }) => {
        pressed.push(opens)
        return Promise.resolve(opens !== 'place')
      },
      ({ opens }) => {
        opened.push(opens)
        return Promise.resolve()
      },
    )
    expect(pressed).toEqual(['page', 'place'])
    expect(opened).toEqual(['page'])
  })

  it('goes back far enough from the deepest page', () => {
    expect(DOUBLE_BACK_KEYS).toHaveLength(8)
    expect(PAGE_BACK_KEYS).toHaveLength(3)
  })
})

// Scene: the target screen's cursor, as the emulator showed it (13 December 2026): with one plate on
// offer HOME and A press it wherever it stands; Down from the upper left plate led nowhere when
// the lower left was the user's own and empty.
describe('targetKeys', () => {
  it('presses HOME and A where one plate is on offer, or the upper left one', () => {
    expect(text(targetKeys(2, [2]) ?? [])).toBe('X Up Up Left A')
    expect(text(targetKeys(3, [3]) ?? [])).toBe('X Up Up Left A')
    expect(text(targetKeys(0, [0, 1, 3]) ?? [])).toBe('X Up Up Left A')
  })

  it('crosses plates on offer alone', () => {
    expect(text(targetKeys(3, [0, 1, 3]) ?? [])).toBe('X Up Up Left Right Down A')
    expect(text(targetKeys(2, [0, 1, 2]) ?? [])).toBe('X Up Up Left Down A')
    expect(text(targetKeys(3, [0, 2, 3]) ?? [])).toBe('X Up Up Left Down Right A')
    expect(text(targetKeys(1, [0, 1, 3]) ?? [])).toBe('X Up Up Left Right A')
  })

  it('gives no path where one would cross a plate not on offer', () => {
    expect(targetKeys(3, [0, 3])).toBeUndefined()
    expect(targetKeys(1, [1, 3])).toBeUndefined()
  })

  it('sends such a target by taps and says so', () => {
    const game: DoubleGame = {
      asks: false,
      places: [{ kind: 'move', place: 0, plate: 3, offered: [0, 3] }],
    }
    const screens = doubleScreens('turn', game)
    expect(screens.at(-1)).toMatchObject({ by: 'taps', keys: [] })
    expect(tapNote(screens)).toContain('by taps')
    expect(names(doubleTaps('turn', game))).toBe('FIGHT move1 plate4')
  })
})

describe('doubleTaps', () => {
  it('taps FIGHT, the move and the plate, or POKÉMON, the slot and SHIFT', () => {
    const game: DoubleGame = {
      asks: false,
      places: [
        { kind: 'move', place: 2, plate: 3, offered: [0, 1, 3] },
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
        { kind: 'move', place: 1, plate: 0, offered: [] },
        { kind: 'move', place: 2, plate: 2, offered: [2] },
      ],
    })
  })

  // Scene: both Pokémon pick Protect; the target screen offers each its own plate alone (seen in
  // the emulator, 13 December 2026).
  it('offers the user’s own plate for a move on itself', () => {
    const picks = [
      { kind: 'move', slot: 3 },
      { kind: 'move', slot: 3 },
    ] as const
    const { places } = gameOfDouble(requestOf(TURN), picks)
    expect(places).toEqual([
      { kind: 'move', place: 3, plate: 2, offered: [2] },
      { kind: 'move', place: 3, plate: 3, offered: [3] },
    ])
  })

  // Scene: the right Pokémon fainted; its plate stands empty, so the left one's move at one
  // Pokémon offers the foes' plates alone.
  it('leaves out the ally’s plate when the ally fainted', () => {
    const { places } = gameOfDouble(requestOf(TURN, party('Zapdos')), [
      { kind: 'move', slot: 0, target: 1 },
      { kind: 'pass' },
    ])
    expect(places).toEqual([{ kind: 'move', place: 0, plate: 1, offered: [0, 1] }])
  })

  // Scene: Gyro Ball at the ally by keys; the screen offers the foes' plates and the ally's.
  it('offers the foes and the ally for a move at one Pokémon, and the ally alone for Helping Hand', () => {
    const picks = [
      { kind: 'move', slot: 0, target: -2 },
      { kind: 'move', slot: 2, target: -1 },
    ] as const
    const { places } = gameOfDouble(requestOf(TURN), picks)
    expect(places[0]).toEqual({ kind: 'move', place: 0, plate: 3, offered: [0, 1, 3] })
    expect(places[1]).toEqual({ kind: 'move', place: 2, plate: 2, offered: [2] })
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
