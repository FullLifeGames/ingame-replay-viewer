// The HP changes of a stream, each with the max HP of the mon at its position by the ROM's rules
// (Replay_OpMaxHp, Replay_OpHp): the team table's, until a MAX_HP writes another (#218). The shot
// tool loads in plain Node, which cannot read the jump's modules (src/gen3/jump/effects.ts), so the
// rule stands here for the maximum alone; rom-shot-hp.test.ts holds the two together.
import { sideOf } from '../src/gen3/stream/format.ts'
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'

import type { HpChange } from './rom-shot-places.ts'

interface Mon {
  slot: number
  maxHp: number
}

interface Maxima {
  /** The party slots' max HP. */
  parties: Readonly<Record<'near' | 'far', number[]>>
  mons: Partial<Record<BattlerPosition, Mon>>
}

const startOf = ({ parties }: Stream): Maxima => {
  const party = (side: 'near' | 'far') => parties[side].map((mon) => mon?.maxHp ?? 0)
  return { parties: { near: party('near'), far: party('far') }, mons: {} }
}

/** What `instruction` changes: the mon of a position, a slot's maximum, or both. */
function follow({ parties, mons }: Maxima, instruction: Instruction): void {
  const { op } = instruction
  if (op === 'sendOut' || op === 'switchIn' || op === 'illusionOff') {
    const { side, slot } = instruction
    mons[side] = { slot, maxHp: parties[sideOf(side)][slot] ?? 0 }
  } else if (op === 'maxHp') {
    const { side, slot, maxHp } = instruction
    parties[sideOf(side)][slot] = maxHp
    const mon = mons[side]
    if (mon?.slot === slot) mon.maxHp = maxHp
  } else if (op === 'hp') {
    // A slot that two mons share holds the maximum of the one whose HP changed last.
    const mon = mons[instruction.side]
    if (mon !== undefined) parties[sideOf(instruction.side)][mon.slot] = mon.maxHp
  }
}

/** Each HP change; one at a position no mon has come to is left out. */
export function hpChanges(stream: Stream): HpChange[] {
  const maxima = startOf(stream)
  return stream.instructions.flatMap((instruction, at) => {
    follow(maxima, instruction)
    if (instruction.op !== 'hp') return []
    const { side: position, hp } = instruction
    const mon = maxima.mons[position]
    return mon === undefined ? [] : [{ at, position, hp, maxHp: mon.maxHp }]
  })
}
