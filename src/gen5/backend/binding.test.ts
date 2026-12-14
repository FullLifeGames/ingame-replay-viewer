import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, FAR, NEAR, numberOf } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { gen5, gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { seedsOf, simulated, writtenFor } from './sim-testing.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40 at position 0, against Tyranitar, mon
// ID 10 at position 1. The logs come from @pkmn/sim: Dugtrio uses the move, Tyranitar splashes.
const DUGTRIO = NEAR.firstMonId
const TYRANITAR = FAR.firstMonId
const { binder, bindEffects } = NUMBERS.effects.moveConditions

const line = (name: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => {
  const which = GEN5_EFFECT_LINES[name]
  const command = which.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD'
  return { command, message: lineId(NUMBERS.text, which), args }
}

/** The binding moves, as @pkmn's Gen 5 data names them: the moves that set `partiallytrapped`. */
const BINDING = [...gen5.moves]
  .filter((move) => move.volatileStatus === 'partiallytrapped')
  .map(({ name }) => name)

/** The line HandlerBindTextSet puts for each binding move, by our name for it. */
const START_LINES: Readonly<Record<string, keyof typeof GEN5_EFFECT_LINES>> = {
  Wrap: 'wrapped',
  Bind: 'squeezed',
  'Fire Spin': 'trappedInFire',
  Clamp: 'clamped',
  'Sand Tomb': 'trappedBySand',
  'Magma Storm': 'trappedBySwirling',
  Whirlpool: 'trappedInVortex',
}

const SEEDS = seedsOf(12)

/** The log of Dugtrio's binding `move` on a seed where it hits, up to the hold's end. */
function bindingLog(move: string): string[] {
  const turns = [[1, 1], ...Array.from({ length: 7 }, () => [2, 1] as const)] as const
  for (const seed of SEEDS) {
    const log = simulated({ moves: [move, 'Splash'] }, { moves: ['Splash'] }, turns, seed)
    if (log.some((one) => one.startsWith('|-activate|') && one.includes(`move: ${move}`))) {
      if (log.some((one) => one.includes('|[partiallytrapped]') && one.includes('-end'))) {
        return log
      }
    }
  }
  throw new Error(`no seed of ${SEEDS.join(', ')} holds with ${move} to its end`)
}

// Scene: Dugtrio binds Tyranitar with each of the seven moves that Gen 5's data gives the
// condition, which HandlerBindTextSet tells apart by the move. Each sets the hold with the binder
// and its own move, says its own line with the held and the binder, plays its own effect as it
// hurts and says the move it lets go of.
describe.each(BINDING)('%s as a binding move', (move) => {
  const log = bindingLog(move)
  const num = gen5Move(move)
  const written = (part: string) => writtenFor(log, part)[0]

  it('is a move that the spec names a line for', () => {
    expect(START_LINES[move], `${move} has no line in the spec`).toBeDefined()
  })

  it("sets the hold by the binder and the move, and says the move's own line", () => {
    const key = START_LINES[move] ?? 'wrapped'
    const value = binder.base + binder.perMon * DUGTRIO + binder.perMove * num
    expect(written('|-activate|')).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR, constant('CONDITION_BIND'), value),
      line(key, TYRANITAR, DUGTRIO),
    ])
  })

  it("plays the move's effect where it hurts, and says the move", () => {
    const hurt = written('[from] move:')
    const name = `MOVE_${move.toUpperCase().replaceAll(' ', '_')}`
    expect(hurt?.[0]).toEqual(cmd('SC_EFFECT_BY_POS', TYRANITAR_POS, numberOf(bindEffects, name)))
    expect(hurt?.at(-1)).toEqual(line('hurtByBind', TYRANITAR, num))
  })

  it('says the move it lets go of', () => {
    expect(written('|-end|')?.at(-1)).toEqual(line('freedFromBind', TYRANITAR, num))
  })
})

const TYRANITAR_POS = FAR.pos

describe('the lines of the binding moves', () => {
  it('differ from one another, each by its own label', () => {
    const labels = BINDING.map((move) => GEN5_EFFECT_LINES[START_LINES[move] ?? 'wrapped'].label)
    expect(new Set(labels).size).toBe(BINDING.length)
  })
})
