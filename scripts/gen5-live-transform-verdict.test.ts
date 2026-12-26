import { describe, expect, it } from 'vitest'

import {
  clientsMiss,
  listMiss,
  movesMiss,
  namesMimic,
  printedOurs,
} from './gen5-live-transform-verdict.ts'

// Scene: at each menu the live run of copied moves compares the front's move slots in main RAM with
// Showdown's request and the list beside the game with the rows of the log so far. After a refused
// pick it looks whether the page printed a line of ours, which would stand in for the game's.
const slot = (move: number, pp: number, maxPp = pp) => ({ move, pp, maxPp })
const list = (rows: readonly string[], apart: readonly string[] = []) => ({
  heading: `Not shown in the game (${String(rows.length)})`,
  rows,
  apart,
})

describe('movesMiss', () => {
  const asked = [slot(57, 5), slot(105, 4, 5)]

  it('passes the slots that the request lists', () => {
    expect(movesMiss([slot(57, 5), slot(105, 4, 5)], asked)).toBeUndefined()
  })

  it.each([
    ['another count', [slot(57, 5)]],
    ['another move', [slot(57, 5), slot(94, 4, 5)]],
    ['other PP', [slot(57, 5), slot(105, 5)]],
    ['other most PP', [slot(57, 5), slot(105, 4, 8)]],
  ])('names %s', (_, held) => {
    expect(movesMiss(held, asked)).toContain('the request')
  })
})

// Scene: after each send-in and Transform the run reads whether the clients' copies turned into
// another Pokémon, and the moves of those that are not in front.
describe('clientsMiss', () => {
  const want = [
    { species: 'Ditto', transformed: true },
    { species: 'Mew', transformed: false, moves: [144, 94] },
  ]
  const mon = (transformed: boolean, moves: readonly number[] = [144, 94]) => ({
    transformed,
    moves,
  })

  it('passes the copies as the simulator has them', () => {
    expect(clientsMiss([mon(true, [57]), mon(false)], want)).toBeUndefined()
  })

  it.each([
    ['a Pokémon that did not turn', [mon(false), mon(false)], 'Ditto is not transformed'],
    ['one that turned and left', [mon(true), mon(true)], 'Mew is transformed'],
    ['other moves of one in the party', [mon(true), mon(false, [57])], 'Mew holds 57 for 144,94'],
    ['one that was not read', [mon(true)], 'Mew was not read'],
  ])('names %s', (_, held, miss) => {
    expect(clientsMiss(held, want)).toBe(miss)
  })
})

describe('listMiss', () => {
  const want = list(['line 1: a', 'line 4: b'], ['line 2: c'])

  it('passes the same list', () => {
    expect(listMiss(list(['line 1: a', 'line 4: b'], ['line 2: c']), want)).toBeUndefined()
  })

  it('names a list the page hides', () => {
    expect(listMiss(undefined, want)).toContain('no list')
  })

  it.each([
    ['a row that ran ahead', list(['line 1: a', 'line 4: b', 'line 9: d'], ['line 2: c'])],
    ['a row that is missing', list(['line 1: a'], ['line 2: c'])],
    ['another row of the closed part', list(['line 1: a', 'line 4: b'], [])],
  ])('names %s', (_, shown) => {
    expect(listMiss(shown, want)).toBeDefined()
  })
})

describe('namesMimic', () => {
  it("finds the row of Mimic's copy", () => {
    const row = (line: string) => list([`line 9: an event the game does not play yet: ${line}`])
    expect(namesMimic(row('|-start|p1a: Blissey|Mimic|Recover'))).toBe(true)
    expect(namesMimic(row('|move|p1a: Blissey|Mimic|p2a: Snorlax'))).toBe(false)
  })
})

describe('printedOurs', () => {
  it('tells a line of ours by the mark of its block', () => {
    expect(printedOurs([{ name: 'turn1-answered' }, { name: 'refused1-answered' }])).toBe(true)
    expect(printedOurs([{ name: 'pp1-answered' }, { name: 'picked' }])).toBe(false)
  })
})
