// The player's answer to a menu of the battle (#175), from pokebw2 by scripts/gen5-bw2-action.ts
// into the key `action` of build/gen5/bw2.json. Bw2Numbers in bw2-numbers.ts holds it.
import type { StructLayout } from './bw2-numbers.ts'

/** A client's BattleAction: a union whose `action`, at one place in every struct, gives its kind
 * and with it the struct to read. */
export interface ActionNumbers {
  /** The structs of a move (`bits`) and of a switch (`change`), each of the whole action's size. */
  layouts: { bits: StructLayout; change: StructLayout }
  /** The kinds of an action (`BATTLE_ACTION_*`). */
  kinds: Record<string, number>
  /** The client's cmdLimitTime, which closes an open menu when it is not 0. */
  cmdLimitTime: LimitNumbers
}

/** A member of the client by the client's actions, where an answer's pointer leads. */
export interface LimitNumbers {
  /** The bytes from the member to the actions. */
  before: number
  /** The member's width in bytes. */
  size: number
}
