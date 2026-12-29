// The player's own party as the game's menus and the party list's summary show it (#258): the
// request holds each member's stats, moves and item, which the battle log never writes. The first
// part gives each member an ITEM and a SET; a later one gives a SET again for a member whose record
// the request changed, such as by a move that spent PP. What the log says of an item later comes
// with the translation. A record holds an item or a move that the game lacks in another's place,
// so it is listed with the fallbacks before the log names it.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import type { Fallback } from './fallbacks'
import { requestMoveOf, requestNameOf } from './live-move'
import { lastPp, type PpSeen } from './live-pp'
import type { MovePlace } from './stream/moves'
import type { Instruction } from './stream/instructions'
import { CHOOSE } from './stream/format'
import { type Found, itemOf } from './tables/lookup'

type RequestMon = Protocol.Request.Pokemon
type SetOp = Extract<Instruction, { op: 'set' }>

const EMPTY: MovePlace = { move: 0, pp: 0, maxPp: 0 }

/** Takes what a record holds, and keeps its fallback. */
type Note = (found: Found) => number

/** `fallbacks` with each content gap once, at the first that names it. */
function onceEach(fallbacks: readonly Fallback[]): Fallback[] {
  const seen = new Map<string, Fallback>()
  for (const each of fallbacks) {
    const key = `${each.kind} ${each.detail}`
    if (!seen.has(key)) seen.set(key, each)
  }
  return [...seen.values()]
}

/** The fallbacks of a part: the start's, the translation's by its log lines, and those of the
 * records that neither names. */
export function withListed(
  named: readonly Fallback[],
  listed: readonly Fallback[],
): readonly Fallback[] {
  const known = new Set(named.map(({ kind, detail }) => `${kind} ${detail}`))
  const rest = listed.filter(({ kind, detail }) => !known.has(`${kind} ${detail}`))
  return [...named, ...rest]
}

/** The most PP a move takes in the battle's generation: with three PP Ups, which Showdown gives each
 * move that takes them. */
function mostPp(name: string, gen: number): number {
  const { pp, noPPBoosts } = Dex.forGen(gen).moves.get(requestNameOf(name))
  return noPPBoosts ? pp : Math.floor((pp * 8) / 5)
}

/** The move places of `mon` in slot `slot`, with the PP the requests showed, and the most where
 * they showed none. */
function movesOf(
  mon: RequestMon,
  slot: number,
  { seen, gen, note }: { seen: PpSeen; gen: number; note: Note },
): MovePlace[] {
  const moves = mon.moves.slice(0, CHOOSE.moveCount).map((name) => {
    const move = note(requestMoveOf(name))
    const last = lastPp(seen, slot, move)
    const most = mostPp(name, gen)
    return { move, ...(last ?? { pp: most, maxPp: most }) }
  })
  return [...moves, ...Array.from({ length: CHOOSE.moveCount - moves.length }, () => EMPTY)]
}

/** The last SET of `slot` in `whole`, as text to compare. */
const sentOf = (whole: readonly Instruction[], slot: number): string =>
  JSON.stringify(whole.findLast((one) => one.op === 'set' && one.slot === slot))

/** What a part's records read: the list of the request, the party slot at each of its rows, the
 * PP the requests showed, this one among them, and the battle's generation. */
export interface Listed {
  readonly request: Protocol.Request
  readonly order: readonly number[]
  readonly seen: PpSeen
  readonly gen: number
}

/** The records of a part, and the fallbacks of every item and move that the game holds of them,
 * the `before` of the earlier parts among them. */
export interface Records {
  readonly instructions: Instruction[]
  readonly listed: readonly Fallback[]
}

/** The ITEMs and SETs of a part that ends with a menu or with PART_END, after the instructions the
 * game has, `whole`. */
export function partyRecords(
  whole: readonly Instruction[],
  { request, order, seen, gen }: Listed,
  before: readonly Fallback[],
): Records {
  const first = !whole.some(({ op }) => op === 'set')
  const listed = [...before]
  // A record has no log line, so its fallback takes the first, as the start's do.
  const note: Note = ({ number, fallback }) => {
    if (fallback !== undefined) listed.push({ line: 0, ...fallback })
    return number
  }
  const instructions = (request.side?.pokemon ?? []).flatMap((mon, row): Instruction[] => {
    const slot = order[row] ?? row
    const { atk, def, spe, spa, spd } = mon.stats
    const stats = { atk, def, spe, spa, spd }
    const moves = movesOf(mon, slot, { seen, gen, note })
    const set: SetOp = { op: 'set', side: 'near', slot, stats, moves }
    if (!first) return JSON.stringify(set) === sentOf(whole, slot) ? [] : [set]
    const item = mon.item === '' ? 0 : note(itemOf(mon.item))
    return [{ op: 'item', side: 'near', slot, item }, set]
  })
  return { instructions, listed: onceEach(listed) }
}
