import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, at position 0 against Bob's
// Tyranitar, mon ID 10, at position 1. Where Synchronize's status fails on a Pokémon that has
// another one, Showdown marks the line of the move that set it off `[still]` and drops its target,
// although the game showed the move before it reached the ability (#224).
const move = (name: string) => `|move|p1a: Dugtrio|${name}||[still]`
const SYNCHRONIZE = '|-activate|p2a: Tyranitar|ability: Synchronize'

/** The commands of the move's line. */
function opened(...lines: string[]) {
  const { actions } = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
  return actions.flat().find((event) => event.line === NEXT + 1)?.commands
}

const animated = (name: string) => [
  { command: 'SC_MOVE_MSG', args: [40, gen5Move(name)] },
  { command: 'SC_MOVE_ANIM', args: [0, 1, gen5Move(name), expect.any(Number)] },
]

describe("a move that Showdown marks still for Synchronize's bare failure", () => {
  it("plays its animation at Synchronize's holder", () => {
    const commands = opened(
      move('Scald'),
      '|-damage|p2a: Tyranitar|73/100',
      '|-status|p2a: Tyranitar|brn',
      SYNCHRONIZE,
      '|-fail|p2a: Tyranitar',
    )
    expect(commands).toEqual(animated('Scald'))
  })

  it('plays a status move too', () => {
    const commands = opened(
      move('Will-O-Wisp'),
      '|-status|p2a: Tyranitar|brn',
      SYNCHRONIZE,
      '|-fail|p2a: Tyranitar',
    )
    expect(commands).toEqual(animated('Will-O-Wisp'))
  })

  it('keeps a move that failed itself without an animation', () => {
    expect(opened(move('Thunder Wave'), '|-fail|p1a: Dugtrio')).toHaveLength(1)
  })
})
