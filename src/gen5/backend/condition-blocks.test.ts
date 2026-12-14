import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, NEAR } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { simulated, writtenFor } from './sim-testing.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40. The logs
// come from @pkmn/sim.
const DUGTRIO = NEAR.firstMonId

const line = (name: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => {
  const which = GEN5_EFFECT_LINES[name]
  const command = which.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD'
  return { command, message: lineId(NUMBERS.text, which), args }
}

// Scene: Tyranitar taunts the slower Dugtrio before it can use Swords Dance, and the move is
// stopped. ServerDisplay_MoveFailMessage puts the line of the taunt with the Pokémon and the
// move it cannot use.
describe('a move that Taunt stops', () => {
  const log = simulated(
    { moves: ['Swords Dance', 'Splash'], rest: { item: 'Iron Ball' } },
    { moves: ['Taunt', 'Splash'] },
    [[1, 1]],
  )

  it('is a cant line of the simulator with the move that was stopped', () => {
    expect(log).toContain('|cant|p1a: Dugtrio|move: Taunt|Swords Dance')
  })

  it("says the Pokémon and the move that Taunt stops, as the game's line has them", () => {
    expect(writtenFor(log, '|cant|')[0]).toEqual([
      line('tauntBlocked', DUGTRIO, gen5Move('Swords Dance')),
    ])
  })
})

// Scene: Dugtrio's Trump Card is encored, and its PP runs out in the third turn while Tyranitar's
// Pressure takes two for each use. Showdown ends the Encore at that turn's end, a turn before the
// client's count would; the server cures the condition first (CureMoveCondition), then says its
// end.
describe('an Encore that ends because its move has no PP', () => {
  const log = simulated(
    { moves: ['Trump Card', 'Splash'] },
    { moves: ['Encore', 'Splash'], rest: { ability: 'Pressure' } },
    [
      [1, 2],
      [1, 1],
      [1, 2],
    ],
  )

  it('is an end that the simulator writes at a turn it counts as its own', () => {
    expect(log).toContain('|-end|p1a: Dugtrio|Encore')
  })

  it('cures the condition before it says the end', () => {
    expect(writtenFor(log, '|-end|')[0]).toEqual([
      cmd('SC_OP_CURE_MOVE_CONDITION', DUGTRIO, constant('CONDITION_ENCORE')),
      line('encoreEnded', DUGTRIO),
    ])
  })
})
