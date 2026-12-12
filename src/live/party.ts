// The order of a player's party in a game that follows Showdown's request: the incoming Pokémon
// takes the front's place and the front takes its. Both Black 2 (#177) and Emerald (#192) follow
// it from the order at the start, and each backend checks its own picks against the request.

import type { BattleScript } from '../script/events'
import type { Side } from '../script/types'

/** The front's place in a party. */
export const FRONT_PLACE = 0

/** BattleParty_Swap: a copy of `order` with the entries at `pos` and `slot` swapped. */
export function sendInSwap(order: readonly number[], pos: number, slot: number): number[] {
  const [atPos, atSlot] = [order[pos], order[slot]]
  if (atPos === undefined || atSlot === undefined) {
    const missing = atPos === undefined ? pos : slot
    throw new Error(`the party of ${String(order.length)} has no slot ${String(missing)}`)
  }
  const swapped = [...order]
  swapped[pos] = atSlot
  swapped[slot] = atPos
  return swapped
}

/** The team indexes of `side`'s party in Showdown's list order after every send-in of the side in
 * `events`, from the order `first` at the start. Throws on a send-in the order lacks. */
export function followOrder(
  first: readonly number[],
  events: BattleScript['events'],
  side: Side,
): number[] {
  let order = [...first]
  for (const event of events) {
    if (event.kind !== 'switchIn' || event.who.side !== side) continue
    order = sendInSwap(order, FRONT_PLACE, order.indexOf(event.who.index))
  }
  return order
}
