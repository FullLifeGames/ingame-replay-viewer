// What the ROM holds of a battle at one place in the instruction stream (#217), read from the stream
// alone, so the jump to a turn needs nothing beside the bytes.
import type { Op } from '../stream/format'
import type { Instruction, Stream } from '../stream/instructions'
import { type BattleState, freshState, type OpOf } from './battle-state'
import { EFFECTS } from './effects'

/** The state the first `at` instructions of `stream` leave. */
export function readState(
  stream: Pick<Stream, 'parties' | 'instructions'>,
  at: number,
): BattleState {
  const state = freshState(stream.parties)
  for (const instruction of stream.instructions.slice(0, at)) apply(state, instruction)
  return state
}

/** Changes `state` as the ROM does by playing `instruction`. */
export function apply<K extends Op>(state: BattleState, instruction: OpOf<K>): void {
  const effect = EFFECTS[instruction.op] as (state: BattleState, instruction: OpOf<K>) => void
  effect(state, instruction)
}

/** The ops that change an HP number, or who stands where. */
const HP_OPS: ReadonlySet<Op> = new Set<Op>([
  'sendOut',
  'withdraw',
  'switchIn',
  'illusionOff',
  'hp',
  'faint',
  'maxHp',
  'mon',
  // Ally Switch changes who stands where.
  'move',
])

/**
 * Changes the HP numbers of `state`, and who stands where, as the ROM does by playing
 * `instruction`, and leaves the rest of the battle out: for a reader of the numbers alone.
 */
export function applyHp(state: BattleState, instruction: Instruction): void {
  if (HP_OPS.has(instruction.op)) apply(state, instruction)
}
