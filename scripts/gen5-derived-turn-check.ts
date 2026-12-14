// The derivation of the condition turn check (#202) for the table of gen5-derived-table.ts: what
// src/gen5/backend/turn-check.ts computes from the effects' numbers.
import { turnCheckCommand, turnsOf } from '../src/gen5/backend/turn-check.ts'
import type { EffectNumbers } from '../src/gen5/bw2-flow-numbers.ts'

/** The turns that the value of each counted condition holds, and the turn check over two Pokémon
 * (#202). */
export function turnCheckParts({ moveConditions, turnCheck }: EffectNumbers) {
  const { taunt, encore, binder, perishSong } = moveConditions
  const [, walked = 0, packed = 0] = turnCheckCommand(turnCheck, [1, 2]).args
  return {
    taunt: { value: turnsOf(turnCheck, taunt.base) },
    encore: { value: turnsOf(turnCheck, encore.base) },
    bind: { value: turnsOf(turnCheck, binder.base) },
    perishSong: { value: turnsOf(turnCheck, perishSong) },
    walked: { value: walked },
    packed: { value: packed },
  }
}
