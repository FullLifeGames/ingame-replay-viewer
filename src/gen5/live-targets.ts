// Where a move of a double aims (#199): Black 2's menu answers with a battle position, and
// Showdown's choice counts from the user's side, the foes 1 and 2 and the player's own places -1 and
// -2, each from its side's first place. Both sides' first places are the first positions of their
// clients in the battle's setup, as battlePos walks them. Pure: no Node, no DOM.
import { clientOf } from './backend/slots.ts'
import { battlePos } from './battle-mons.ts'
import type { BattleSetup } from './bw2-numbers.ts'

/** Showdown's target for the battle position `pos`, as the player counts it. */
export function targetOf(setup: BattleSetup, pos: number): number {
  const client = setup.posClientIds[pos]
  const index = setup.posClientIds.slice(0, pos).filter((id) => id === client).length
  if (client === clientOf(setup, 'far')) return index + 1
  if (client === clientOf(setup, 'near')) return -(index + 1)
  throw new Error('the game aims at a position that is neither the player’s nor the foe’s')
}

/** The battle position of Showdown's `target`, as the player counts it. */
export const positionOf = (setup: BattleSetup, target: number): number =>
  battlePos(setup, clientOf(setup, target > 0 ? 'far' : 'near'), Math.abs(target) - 1)

/** Showdown's target for the battle position `pos` the game's player aimed at, or undefined where
 * Showdown asks for none (no `aims`, `aimsAt` in ../live/answer.ts): the game gives a target to
 * every move of a single and to Struggle (D8). */
export const askedTarget = (
  setup: BattleSetup,
  aims: readonly number[],
  pos: number | undefined,
): number | undefined => (pos === undefined || aims.length === 0 ? undefined : targetOf(setup, pos))
