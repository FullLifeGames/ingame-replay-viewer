// The keys of a double's menus (scripts/wasm-run-choose-keys.ts, #251). The cursor's walks are
// those of the game's own tests (rom/gen3/test/replay_live_double.c).
import { describe, expect, it } from 'vitest'

import { POSITION } from '../src/gen3/stream/format.ts'
import { backKeys, leftPresses, moveKeys, samePick, sayPick } from './wasm-run-choose-keys.ts'

const { near, far, nearRight, farRight } = POSITION
const ALL = new Set<number>([near, far, nearRight, farRight])
const pressed = ({ keys }: ReturnType<typeof moveKeys>) =>
  keys.flatMap((press) => ('key' in press ? [press.key] : []))

describe('the target cursor of a double (#251)', () => {
  it('goes left from the far left foe to the far right one, the ally and back', () => {
    const walk = [far, farRight, nearRight].map((to) => leftPresses(near, ALL, to))
    expect(walk).toEqual([0, 1, 2])
  })

  it('passes over the user, the right one too', () => {
    const walk = [far, farRight, near].map((to) => leftPresses(nearRight, ALL, to))
    expect(walk).toEqual([0, 1, 2])
  })

  it('starts at the other foe where the far left one fell, and passes over a fallen ally', () => {
    const standing = new Set<number>([near, farRight])
    expect(leftPresses(near, standing, farRight)).toBe(0)
    expect(leftPresses(nearRight, standing, near)).toBe(1)
  })

  it('refuses a position where nobody stands', () => {
    expect(() => leftPresses(near, new Set([near, far]), farRight)).toThrow('position 3')
  })
})

describe('the keys of a double’s menus (#251)', () => {
  it('walks to the target and confirms it', () => {
    const keys = moveKeys(1, false, { kind: 'pick', steps: 2, target: nearRight })
    const picked = ['UP', 'LEFT', 'A', 'UP', 'LEFT', 'RIGHT', 'A', 'LEFT', 'LEFT', 'A']
    expect(pressed(keys)).toEqual(picked)
    expect(keys.want).toEqual({ end: 'move', slot: 1, tera: false, target: nearRight })
  })

  it('presses one more A for a move that shows whom it hits, and names no target', () => {
    const keys = moveKeys(0, true, { kind: 'show' })
    expect(pressed(keys)).toEqual(['UP', 'LEFT', 'A', 'UP', 'LEFT', 'START', 'A', 'A'])
    expect(keys.want).toEqual({ end: 'move', slot: 0, tera: true })
  })

  it('keeps a single’s keys, without a target', () => {
    expect(pressed(moveKeys(3, false))).toEqual([
      'UP',
      'LEFT',
      'A',
      'UP',
      'LEFT',
      'RIGHT',
      'DOWN',
      'A',
    ])
  })

  it('goes back with B', () => {
    expect(pressed(backKeys())).toEqual(['B'])
    expect(backKeys().want.end).toBe('back')
  })

  it('fails a pick at another target, where the script aimed', () => {
    const want = { end: 'move', slot: 0, tera: false, target: farRight } as const
    expect(samePick({ ...want, target: far }, want)).toBe(false)
    expect(samePick(want, want)).toBe(true)
    expect(samePick({ ...want, target: far }, { end: 'move', slot: 0, tera: false })).toBe(true)
    expect(sayPick(want)).toBe('the move at place 0 at position 3')
  })
})
