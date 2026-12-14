import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, NEAR } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { seedsOf, simulated, writtenFor } from './sim-testing.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40, against Tyranitar, mon ID 10. The logs
// come from @pkmn/sim: Tyranitar sets Spikes, seeds Dugtrio and wraps it, and Dugtrio spins.
const DUGTRIO = NEAR.firstMonId

const line = (name: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => {
  const which = GEN5_EFFECT_LINES[name]
  const command = which.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD'
  return { command, message: lineId(NUMBERS.text, which), args }
}

const SEEDS = seedsOf(12)
/** GetClientSide: the side argument of Alice's lines. */
const NEAR_SIDE = NEAR.client & NUMBERS.effects.sideMask

/** The log of a battle where Tyranitar's `moves` come first, one in each turn, and Dugtrio spins at
 * the turn after them, on the first seed where the hold lands. */
function spinLog(moves: readonly number[]): string[] {
  const turns = [...moves.map((far) => [2, far] as const), [1, 4] as const]
  for (const seed of SEEDS) {
    const log = simulated(
      { moves: ['Rapid Spin', 'Splash'] },
      { moves: ['Spikes', 'Leech Seed', 'Wrap', 'Splash'] },
      turns,
      seed,
    )
    if (moves.includes(3) === log.some((one) => one.startsWith('|-activate|'))) return log
  }
  throw new Error('no seed lets Tyranitar land its moves')
}

const cured = (condition: string) => cmd('SC_OP_CURE_MOVE_CONDITION', DUGTRIO, constant(condition))

// Scene: Dugtrio is seeded, wrapped and has Spikes on its side, and Rapid Spin frees it from all
// three. HandlerRapidSpin cures Leech Seed with Condition_SetCureMessage's line of the move, then
// the bind with the same line and the bind's move, then removes the side's hazards; the log writes
// the seed, the hazard and the bind, and the writer keeps the log's order. The bind's end
// stands in the middle of a turn, so the client's count does not reach it: the cure comes first.
describe('Rapid Spin with Leech Seed, a bind and Spikes', () => {
  const log = spinLog([1, 2, 3])
  const spin = writtenFor(log, '|-end|', '|-sideend|')

  it('is the log that the simulator writes: the seed, the hazard, then the bind', () => {
    const ends = log.filter((one) => one.startsWith('|-end|') || one.startsWith('|-sideend|'))
    expect(ends.map((one) => one.split('|')[3])).toEqual(['Leech Seed', 'Spikes', 'Wrap'])
  })

  it('cures Leech Seed, then says it frees the Pokémon from the move', () => {
    expect(spin[0]).toEqual([
      cured('CONDITION_LEECH_SEED'),
      line('freedFromBind', DUGTRIO, gen5Move('Leech Seed')),
    ])
  })

  it("clears the hazard with its side's line", () => {
    expect(spin[1]).toEqual([line('spikesEnd', NEAR_SIDE)])
  })

  it('cures the bind, then says it frees the Pokémon from the binding move', () => {
    expect(spin[2]).toEqual([
      cured('CONDITION_BIND'),
      line('freedFromBind', DUGTRIO, gen5Move('Wrap')),
    ])
  })
})

// Scene: Dugtrio is seeded and nothing else holds it, and Rapid Spin frees it.
describe('Rapid Spin with Leech Seed alone', () => {
  const log = spinLog([2])

  it('cures Leech Seed, then says it frees the Pokémon from the move', () => {
    expect(writtenFor(log, '|-end|')[0]).toEqual([
      cured('CONDITION_LEECH_SEED'),
      line('freedFromBind', DUGTRIO, gen5Move('Leech Seed')),
    ])
  })
})
