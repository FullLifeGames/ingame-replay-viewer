import { describe, expect, it } from 'vitest'

import { gen5ScriptOf } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The look that SC_MOVE_ANIM shows for a move by what its handlers did (#162), in the invented
// battle of REPLAY_NUMBERS: Alice's Dugtrio against Bob's Tyranitar.

/** The looks of the moves' animations that the short log `|turn|1` and `lines` writes. */
const looks = (...lines: string[]) =>
  writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
    .actions.flat()
    .flatMap(({ commands }) => commands)
    .filter(({ command }) => command === 'SC_MOVE_ANIM')
    .map(({ args }) => args[3])

// Scene: Skarmory's Thief takes an item, and HandlerThief sets the look of its animation.
describe("Thief's look", () => {
  const HIT = ['|move|p1a: Dugtrio|Thief|p2a: Tyranitar', '|-damage|p2a: Tyranitar|95/100']

  it('is its own with an item taken, and the plain one without', () => {
    const got = '|-item|p1a: Dugtrio|Leftovers|[from] move: Thief|[of] p2a: Tyranitar'
    expect(looks(...HIT, got)).toEqual([NUMBERS.effects.stealLook])
    expect(looks(...HIT)).toEqual([0])
  })
})

// Scene: Jirachi's Thunder Wave meets Latias' Safeguard. ServerControl_SimpleCondition turns the
// animation on only where a target took the status.
describe('a status move that Safeguard keeps off', () => {
  it('has no animation', () => {
    const WAVE = '|move|p2a: Tyranitar|Thunder Wave|p1a: Dugtrio'
    expect(looks(WAVE, '|-activate|p1a: Dugtrio|move: Safeguard')).toEqual([])
    expect(looks(WAVE, '|-status|p1a: Dugtrio|par')).toEqual([0])
  })
})
