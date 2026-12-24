// Spec helpers for the jump's hand-written streams (#218, #240): a single with Cradily, and a
// double in which a disguised Zoroark plays by the party slot of the Latios beside it.
import { expect } from 'vitest'

import type { BattlerPosition } from '../stream/format'
import type { Instruction, Party, Status, Stream, StreamMon } from '../stream/instructions'
import { DUGTRIO, streamOf } from '../stream/testing'
import { openAt } from './index'
import { readState } from './state'
import { compareAt, turnsIn } from './testing'

const mon = (maxHp: number): StreamMon => ({ ...DUGTRIO, maxHp })

/** Cradily's 291, Latios's 301 and Zoroark's 261 near, Zygarde's 418 and another far. */
const NEAR: Party = [mon(291), mon(301), mon(261), null, null, null]
const FAR: Party = [mon(418), mon(100), null, null, null, null]

const sendOut = (side: BattlerPosition, slot: number, hp: number): Instruction => ({
  op: 'sendOut',
  side,
  slot,
  hp,
  status: 'none',
})
export const switchIn = (side: BattlerPosition, slot: number, hp: number): Instruction[] => [
  { op: 'withdraw', side },
  { op: 'switchIn', side, slot, hp, status: 'none' },
]
export const maxHp = (
  side: BattlerPosition,
  slot: number,
  max: number,
  hp: number,
): Instruction => ({
  op: 'maxHp',
  side,
  slot,
  maxHp: max,
  hp,
})
export const hp = (side: BattlerPosition, now: number): Instruction => ({ op: 'hp', side, hp: now })
export const status = (side: BattlerPosition, slot: number, now: Status): Instruction => ({
  op: 'status',
  side,
  slot,
  status: now,
})
export const faint = (side: BattlerPosition): Instruction => ({ op: 'faint', side })
export const dynamax = { op: 'dynamax', side: 'near' } as const satisfies Instruction
export const dynamaxEnd = { op: 'dynamaxEnd', side: 'near' } as const satisfies Instruction

/** The turns' instructions between TURN ops, the first of them turn 1's. */
const turned = (turns: readonly (readonly Instruction[])[]): Instruction[] =>
  turns.flatMap((ops, at) => [{ op: 'turn', number: at + 1 } as const, ...ops])

const END: Instruction = { op: 'end', outcome: 'tie' }

/** A single with Cradily and Zygarde out. */
export const single = (...turns: Instruction[][]): Stream => ({
  ...streamOf([
    { op: 'intro' },
    sendOut('far', 0, 418),
    sendOut('near', 0, 291),
    ...turned([[], ...turns]),
    END,
  ]),
  parties: { near: NEAR, far: FAR },
})

/**
 * A double whose near side has Latios at the left and, from turn 2 on, a Zoroark disguised as it
 * at the right: both play by Latios's party slot, the Zoroark with 219.
 */
export const disguised = (...turns: Instruction[][]): Stream => ({
  ...single(),
  battleType: 'double',
  instructions: [
    { op: 'intro' },
    sendOut('farRight', 1, 100),
    sendOut('far', 0, 418),
    sendOut('nearRight', 0, 291),
    sendOut('near', 1, 301),
    ...turned([
      [
        { op: 'withdraw', side: 'nearRight' },
        maxHp('nearRight', 1, 219, 219),
        { op: 'switchIn', side: 'nearRight', slot: 1, hp: 219, status: 'none' },
      ],
      ...turns,
    ]),
    END,
  ],
})

export const stateAt = (stream: Stream, turn: number) =>
  readState(
    stream,
    stream.instructions.findIndex((one) => one.op === 'turn' && one.number === turn),
  )

/** The state once a jump to `turn` has played its catch-up. */
export function jumpedTo(stream: Stream, turn: number) {
  const { stream: jump, opening } = openAt(stream, turn)
  return readState(jump, opening + 1)
}

/** Every turn of `stream` opens as it is in the whole replay. */
export function expectEveryTurn(stream: Stream): void {
  for (const turn of turnsIn(stream)) {
    const { whole, jump, goesOn, shared } = compareAt(stream, turn)
    expect(jump, `turn ${String(turn)}`).toEqual(whole)
    expect(shared, `turn ${String(turn)}`).toEqual([])
    expect(goesOn).toBe(true)
  }
}

export const catchUpTo = (stream: Stream, turn: number) => {
  const { stream: jump, opening } = openAt(stream, turn)
  return jump.instructions.slice(0, opening)
}
