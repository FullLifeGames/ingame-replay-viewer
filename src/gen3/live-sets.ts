// The player's own party as the game's menus and the party list's summary show it (#258): the
// request holds each member's stats, moves and item, which the battle log never writes. The first
// part gives each member an ITEM and a SET; a later one gives a SET again for a member whose record
// the request changed, such as by a move that spent PP. What the log says of an item later comes
// with the translation.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { requestMoveOf, requestNameOf } from './live-move'
import { lastPp, type PpSeen } from './live-pp'
import type { MovePlace } from './stream/moves'
import type { Instruction } from './stream/instructions'
import { CHOOSE } from './stream/format'
import { itemOf } from './tables/lookup'

type RequestMon = Protocol.Request.Pokemon
type SetOp = Extract<Instruction, { op: 'set' }>

const EMPTY: MovePlace = { move: 0, pp: 0, maxPp: 0 }

/** The most PP a move takes: with three PP Ups, which Showdown gives each move that takes them. */
function mostPp(name: string): number {
  const { pp, noPPBoosts } = Dex.moves.get(requestNameOf(name))
  return noPPBoosts ? pp : Math.floor((pp * 8) / 5)
}

/** The move places of `mon` in slot `slot`, with the PP the requests showed, and the most where
 * they showed none. */
function movesOf(mon: RequestMon, slot: number, seen: PpSeen): MovePlace[] {
  const moves = mon.moves.slice(0, CHOOSE.moveCount).map((name) => {
    const move = requestMoveOf(name).number
    const last = lastPp(seen, slot, move)
    const most = mostPp(name)
    return { move, ...(last ?? { pp: most, maxPp: most }) }
  })
  return [...moves, ...Array.from({ length: CHOOSE.moveCount - moves.length }, () => EMPTY)]
}

/** The last SET of `slot` in `whole`, as text to compare. */
const sentOf = (whole: readonly Instruction[], slot: number): string =>
  JSON.stringify(whole.findLast((one) => one.op === 'set' && one.slot === slot))

/** What a part's records read: the list of the request, the party slot at each of its rows, and the
 * PP the requests showed, this one among them. */
export interface Listed {
  readonly request: Protocol.Request
  readonly order: readonly number[]
  readonly seen: PpSeen
}

/** The ITEMs and SETs of a part that opens a menu, after the instructions the game has, `whole`. */
export function partyRecords(
  whole: readonly Instruction[],
  { request, order, seen }: Listed,
): Instruction[] {
  const first = !whole.some(({ op }) => op === 'set')
  return (request.side?.pokemon ?? []).flatMap((mon, row): Instruction[] => {
    const slot = order[row] ?? row
    const { atk, def, spe, spa, spd } = mon.stats
    const stats = { atk, def, spe, spa, spd }
    const moves = movesOf(mon, slot, seen)
    const set: SetOp = { op: 'set', side: 'near', slot, stats, moves }
    if (!first) return JSON.stringify(set) === sentOf(whole, slot) ? [] : [set]
    const item = mon.item === '' ? 0 : itemOf(mon.item).number
    return [{ op: 'item', side: 'near', slot, item }, set]
  })
}
