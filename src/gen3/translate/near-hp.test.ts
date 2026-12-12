import { describe, expect, it } from 'vitest'

import { scriptOf } from '../../script/testing'
import { translate } from './index'

const LOG = [
  '|-damage|p1a: Dugtrio|150/300',
  '|-damage|p2a: Tyranitar|150/300',
  '|switch|p1a: Skarmory|Skarmory, M|100/200',
  '|switch|p2a: Heracross|Heracross, M|100/100',
]

/** The HP an instruction carries: a bar, a send-out or a switch-in. */
const hpsOf = (nearMaxHp?: readonly number[]) =>
  translate(scriptOf(...LOG), nearMaxHp === undefined ? undefined : { nearMaxHp })
    .instructions.map(({ instruction }) => instruction)
    .flatMap((instruction) =>
      'hp' in instruction
        ? [`${instruction.op} ${instruction.side} ${String(instruction.hp)}`]
        : [],
    )

// Scene (live play, #192): the player's own Pokémon play on their real maximum HP, the foe's on the
// scale of 100, as in Black 2 (#177). The max HP of the near side comes by team index.
describe('the near side’s real maximum HP', () => {
  it('writes the near side’s HP on its real scale, the foe’s on 100', () => {
    expect(hpsOf([300, 250])).toEqual([
      'sendOut far 100',
      'sendOut near 300',
      'hp near 150',
      'hp far 50',
      'switchIn near 125',
      'switchIn far 100',
    ])
  })

  it('keeps the replay’s scale of 100 when no maximum is given', () => {
    expect(hpsOf()).toEqual([
      'sendOut far 100',
      'sendOut near 100',
      'hp near 50',
      'hp far 50',
      'switchIn near 50',
      'switchIn far 100',
    ])
  })
})
