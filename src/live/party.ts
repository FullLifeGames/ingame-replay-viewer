// The order of a player's party in a game that follows Showdown's request: the incoming Pokémon
// takes the place it comes into, the front's in a single, and the Pokémon there takes its. Both
// Black 2 (#177) and Emerald (#192) follow it from the order at the start, and each backend checks
// its own picks against the request.

import type { BattleScript } from '../script/events.ts'
import { placeOf } from '../script/places.ts'
import type { Side } from '../script/types.ts'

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

/** The team indexes of `side`'s party in Showdown's list order after every send-in and every Ally
 * Switch of the side in `events`, from the order `first` at the start. Throws on a send-in the
 * order lacks. An Ally Switch swaps the party's first two entries (ServerControl_MoveCore). */
export function followOrder(
  first: readonly number[],
  events: BattleScript['events'],
  side: Side,
): number[] {
  let order = [...first]
  for (const event of events) {
    if (event.kind === 'swap' && event.who.side === side) order = sendInSwap(order, 0, 1)
    if (event.kind !== 'switchIn' || event.who.side !== side) continue
    order = sendInSwap(order, placeOf(event.who), order.indexOf(event.who.index))
  }
  return order
}
