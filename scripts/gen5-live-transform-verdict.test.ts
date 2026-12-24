import { describe, expect, it } from 'vitest'

import { listMiss, movesMiss, namesImposter, printedOurs } from './gen5-live-transform-verdict.ts'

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

describe('namesImposter', () => {
  it('finds the row of the Transform that Imposter made', () => {
    const line = '|-transform|p1a|p2a|[from] ability: Imposter'
    expect(namesImposter(list([`line 9: an event the game does not play yet: ${line}`]))).toBe(true)
    expect(namesImposter(list(['line 9: an event: |-transform|p1a|p2a']))).toBe(false)
  })
})

describe('printedOurs', () => {
  it('tells a line of ours by the mark of its block', () => {
    expect(printedOurs([{ name: 'turn1-answered' }, { name: 'refused1-answered' }])).toBe(true)
    expect(printedOurs([{ name: 'pp1-answered' }, { name: 'picked' }])).toBe(false)
  })
})
