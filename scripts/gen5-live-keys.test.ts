import { describe, expect, it } from 'vitest'

import { keysOf, pointOf, tapsOf } from './gen5-live-keys'
import type { GamePage } from './gen5-live-page'

// Scene: the live run picks in Black 2's own menus by keys or by touch (#177, as the spike #175).
describe('keysOf', () => {
  it('presses the keys that lead to a move, from the turn menu', () => {
    expect(keysOf({ kind: 'move', place: 0 }).join(' ')).toBe('X Up A X Up Left A')
    expect(keysOf({ kind: 'move', place: 3 }).join(' ')).toBe('X Up A X Up Left Down Right A')
  })

  it('presses the keys that lead to a switch, from the turn menu and from a party list', () => {
    expect(keysOf({ kind: 'switch', place: 3 }).join(' ')).toBe('X Up Right A Down Right A A')
  })
})

describe('tapsOf', () => {
  it('taps the buttons that lead to each pick', () => {
    const names = (taps: ReturnType<typeof tapsOf>) => taps.map(({ name }) => name).join(' ')
    expect(names(tapsOf('turn', { kind: 'move', place: 0 }))).toBe('FIGHT move1')
    expect(names(tapsOf('turn', { kind: 'move', place: 2 }))).toBe('FIGHT move3')
    expect(names(tapsOf('fainted', { kind: 'switch', place: 1 }))).toBe('slot2 SHIFT')
    expect(names(tapsOf('midTurn', { kind: 'switch', place: 2 }))).toBe('slot3 SHIFT')
    expect(names(tapsOf('turn', { kind: 'switch', place: 3 }))).toBe('POKEMON slot4 SHIFT')
  })

  it('names no button beyond the grids', () => {
    expect(() => tapsOf('turn', { kind: 'move', place: 4 })).toThrow('no move button at place 4')
  })
})

// Scene (#247): the tap in the middle of the touch screen, in a tab of its own and in the battle
// room's frame, which stands the screens beside each other in a low window.
describe('pointOf', () => {
  const pageWith = (width: number, height: number, inside?: GamePage['inside']) =>
    ({
      locator: () => ({
        first: () => ({ boundingBox: () => Promise.resolve({ x: 100, y: 50, width, height }) }),
      }),
      ...(inside === undefined ? {} : { inside }),
    }) as unknown as GamePage
  const inside = () => Promise.resolve({ x: 0, y: 0 })
  const middle = { name: 'FIGHT', x: 0.5, y: 0.5 }

  it('finds the lower screen of two above each other', async () => {
    expect(await pointOf(pageWith(256, 384), middle)).toEqual({ x: 228, y: 338 })
    expect(await pointOf(pageWith(256, 384, inside), middle)).toEqual({ x: 228, y: 338 })
  })

  it('finds the right screen of two beside each other, in a frame alone', async () => {
    expect(await pointOf(pageWith(512, 192, inside), middle)).toEqual({ x: 484, y: 146 })
    // A tab of its own keeps the screens above each other in the middle of a wide canvas.
    expect(await pointOf(pageWith(512, 192), middle)).toEqual({ x: 356, y: 194 })
  })
})
