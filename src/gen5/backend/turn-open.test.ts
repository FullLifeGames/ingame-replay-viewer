import { describe, expect, it } from 'vitest'

import { NEXT, scriptOf } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40, at position 0; Tyranitar, mon ID
// 10, at position 1.

/** The commands by name of the first event of turn 2 that writes any, after a turn 1 whose move
 * leaves its line in the window. */
function turnTwoOpens(...lines: string[]): string[] {
  const { actions } = writeScript(
    scriptOf(
      '|turn|1',
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|50/100',
      '|turn|2',
      ...lines,
    ),
    NUMBERS,
  )
  // Line NEXT is `|turn|1`, so `|turn|2` stands at NEXT + 3.
  const first = actions.flat().find((write) => write.line > NEXT + 3 && write.commands.length > 0)
  return first?.commands.map((command) => command.command) ?? []
}

// Scene: Dugtrio eats its Custap Berry before it moves (smogtours-gen5ou-862240, turn 20, with
// the invented battle's Pokémon). The server sends no line before the berry, so the window would
// still show turn 1's last line; ServerControl_TurnCheck's hide clears it first (plan D3).
describe('a turn that opens with no line', () => {
  it('a turn that opens with Custap Berry’s item hides the window first', () => {
    const opens = turnTwoOpens(
      '|-enditem|p1a: Dugtrio|Custap Berry|[eat]',
      '|-activate|p1a: Dugtrio|item: Custap Berry|[consumed]',
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
    )
    expect(opens).toEqual(['SC_HIDE_MSG_WINDOW', 'SC_USE_HELD_ITEM'])
  })

  it('hides with the turn check’s own argument', () => {
    const { actions } = writeScript(
      scriptOf('|turn|1', '|-enditem|p1a: Dugtrio|Custap Berry|[eat]'),
      NUMBERS,
    )
    expect(actions.flat().find((write) => write.commands.length > 0)?.commands[0]).toEqual({
      command: 'SC_HIDE_MSG_WINDOW',
      args: [NUMBERS.effects.hideWindow],
    })
  })

  it('a turn that opens with a move’s line hides nothing', () => {
    const opens = turnTwoOpens(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
    )
    expect(opens).toEqual(['SC_MOVE_MSG', 'SC_MOVE_ANIM'])
  })
})
