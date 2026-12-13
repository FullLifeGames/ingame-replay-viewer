import { describe, expect, it } from 'vitest'

import { keysOf, tapsOf } from './gen5-live-keys'

// Scene: the live run picks in Black 2's own menus by keys or by touch (#177, as the spike #175).
describe('keysOf', () => {
  it('presses the keys that lead to a move, from the turn menu', () => {
    expect(keysOf('turn', { kind: 'move', place: 0 }).join(' ')).toBe('X Up A X Up Left A')
    expect(keysOf('turn', { kind: 'move', place: 3 }).join(' ')).toBe(
      'X Up A X Up Left Down Right A',
    )
  })

  it('presses the keys that lead to a switch, from the turn menu and from a party list', () => {
    expect(keysOf('turn', { kind: 'switch', place: 3 }).join(' ')).toBe(
      'X Up Right A Down Right A A',
    )
    expect(keysOf('fainted', { kind: 'switch', place: 1 }).join(' ')).toBe('X Right A A')
    expect(keysOf('midTurn', { kind: 'switch', place: 4 }).join(' ')).toBe('X Down Down A A')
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
