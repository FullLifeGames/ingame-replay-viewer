import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// A move whose line carries `[from]` but that no other move called (#141): Pursuit on a switch
// names itself, and a locked move's next turn names `lockedmove`. Both play as a first use; a
// move another move calls still waits whole (unplayed-causes.test.ts). The battle of
// REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40 at position 0, meets Bob's Tyranitar, mon ID 10 at
// position 1.

const DUGTRIO = 40

/** The fallbacks of the short log `|turn|1` and `lines`, and the commands of the action that
 * opens at each of `lines`, by its index there. */
function written(...lines: string[]) {
  const { actions, fallbacks } = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
  const opening = (index: number) =>
    actions.find(([first]) => first?.line === NEXT + 1 + index)?.flatMap((event) => event.commands)
  return { opening, fallbacks }
}

// Scene: Latios switches out, and Scizor's Pursuit hits it first (census replay
// smogtours-gen5ou-996448, lines 74 to 79, rewritten for Dugtrio and Tyranitar).
// HandlerPursuitStart queues the interrupt; ServerControl_SwitchOut runs the Pursuit's action
// through ActionOrder_InterruptProc, a whole ServerControl_Fight, before its recall.
describe('Pursuit on a switch', () => {
  const lines = [
    '|-activate|p2a: Tyranitar|move: Pursuit',
    '|move|p1a: Dugtrio|Pursuit|p2a: Tyranitar|[from] Pursuit',
    '|-damage|p2a: Tyranitar|0 fnt',
    '|faint|p2a: Tyranitar',
  ]

  it('lists no fallback', () => {
    expect(written(...lines).fallbacks).toEqual([])
  })

  it('writes nothing for the activation, and the move line and look for the move', () => {
    const { opening } = written(...lines)
    expect(opening(0)).toEqual([])
    expect(opening(1)?.slice(0, 2)).toEqual([
      { command: 'SC_MOVE_MSG', args: [DUGTRIO, gen5Move('Pursuit')] },
      { command: 'SC_MOVE_ANIM', args: [0, 1, gen5Move('Pursuit'), 0] },
    ])
  })
})

// Scene: Dragonite's Outrage goes on a second turn (census replay smogtours-gen5ou-996448, line
// 210). The client sets the locked move as the turn's fight action, and ServerControl_Fight runs
// it as any move: no called move, and ServerDisplay_MoveMessage puts the move's own line.
describe("a locked move's next turn", () => {
  it('writes what the first turn wrote, and lists no fallback', () => {
    const { opening, fallbacks } = written(
      '|move|p1a: Dugtrio|Outrage|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|70/100',
      '|turn|2',
      '|move|p1a: Dugtrio|Outrage|p2a: Tyranitar|[from] lockedmove',
      '|-damage|p2a: Tyranitar|40/100',
    )
    expect(fallbacks).toEqual([])
    expect(opening(3)).toEqual(opening(0))
    expect(opening(0)?.[0]).toEqual({
      command: 'SC_MOVE_MSG',
      args: [DUGTRIO, gen5Move('Outrage')],
    })
  })
})

// Scene: Dugtrio digs, and comes up a turn later. The simulator marks the release with the same
// `[from] lockedmove` as a locked move's turn (the twoturnmove condition's onLockMove), but the
// game's release sets its own look (ServerControl_CheckChargeTurn), which the backend does not
// play after a spent charge turn yet: the release waits as a called move, as before #141.
describe("a two-turn move's release", () => {
  it("Dig's release turn `[from] lockedmove` after its charge turn holds a called move", () => {
    const { opening, fallbacks } = written(
      '|move|p1a: Dugtrio|Dig||[still]',
      '|-prepare|p1a: Dugtrio|Dig',
      '|turn|2',
      '|move|p1a: Dugtrio|Dig|p2a: Tyranitar|[from] lockedmove',
      '|-damage|p2a: Tyranitar|40/100',
    )
    const called = 'Black 2 does not play this yet: a called move'
    expect(fallbacks.filter((one) => one.line > NEXT + 3)).toEqual([
      { line: NEXT + 4, kind: 'unplayed', event: 'move', detail: called },
      { line: NEXT + 5, kind: 'unplayed', event: 'damage', detail: called },
    ])
    expect(opening(3)).not.toContainEqual(expect.objectContaining({ command: 'SC_MOVE_MSG' }))
  })
})
