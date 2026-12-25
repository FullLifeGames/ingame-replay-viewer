// The keys of a move with a gimmick (scripts/wasm-run-choose-keys.ts, #252): START before the move,
// and B out of the Z view. The game's own tests walk the same keys (rom/gen3/test).
import { describe, expect, it } from 'vitest'

import { gameShows } from './wasm-live-double-picks.ts'
import { moveKeys, sayPick } from './wasm-run-choose-keys.ts'

const pressed = ({ keys }: ReturnType<typeof moveKeys>) =>
  keys.flatMap((press) => ('key' in press ? [press.key] : []))
const shots = ({ keys }: ReturnType<typeof moveKeys>) =>
  keys.flatMap((press) => (press.shot === undefined ? [] : [press.shot]))

describe('the keys of a move with a gimmick (#252)', () => {
  it('presses START between the move’s place and A, and keeps a picture before and after', () => {
    const keys = moveKeys(1, 'mega')
    expect(pressed(keys)).toEqual(['UP', 'LEFT', 'A', 'UP', 'LEFT', 'RIGHT', 'START', 'A'])
    expect(shots(keys)).toEqual(['action', 'moves', 'moves-mega'])
    expect(keys.want).toEqual({ end: 'move', slot: 1, gimmick: true })
  })

  // Scene: START opens the Z view of the move at place 2, B leaves it, and the pick is made from
  // the four moves.
  it('leaves the Z view with B and picks from the four moves', () => {
    const keys = moveKeys(1, undefined, undefined, 2)
    expect(pressed(keys)).toEqual([
      ...['UP', 'LEFT', 'A', 'UP', 'LEFT'],
      ...['DOWN', 'START', 'B'],
      ...['UP', 'LEFT', 'RIGHT', 'A'],
    ])
    expect(shots(keys)).toEqual(['action', 'moves', 'moves-z-view', 'moves-z-left'])
    expect(keys.want).toEqual({ end: 'move', slot: 1, gimmick: false })
  })

  it('names a pick with its gimmick', () => {
    expect(sayPick({ end: 'move', slot: 2, gimmick: true })).toBe('the move at place 2 with START')
  })
})

// Scene: a double's game opens its target pick behind a damaging Z-Move and Max Move, whatever the
// base move hits.
describe('what a double asks behind the move menu with a gimmick (#252)', () => {
  it.each([
    ['Earthquake', undefined, 'show'],
    ['Earthquake', 'zmove', 'pick'],
    ['Earthquake', 'max', 'pick'],
    ['Moonlight', 'zmove', 'none'],
    ['Follow Me', 'max', 'none'],
    ['Earthquake', 'mega', 'show'],
  ] as const)('%s with %s gives %s', (move, gimmick, shown) => {
    expect(gameShows(move, gimmick)).toBe(shown)
  })
})
