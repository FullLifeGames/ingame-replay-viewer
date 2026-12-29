// The PP of the player's party (#230, #271). Showdown's requests show them for the Pokémon in place
// alone, and none for a move it is locked into or for the stand-in of a recharge turn. So the PP of
// a move now are the ones last shown, less what the log has spent since (../live/spent-pp.ts), and
// with none shown its most less all that the log has spent. A Pokémon goes by its party slot, which
// the order of the request's list gives at its place, and a move by the expansion's number.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { mostPp, type SpentPp } from '../live/spent-pp'
import { requestMoveOf, requestNameOf } from './live-move'

interface Pp {
  readonly pp: number
  readonly maxPp: number
}

/** PP that a request showed, with what the log had spent of the move by then. */
interface Shown extends Pp {
  readonly spent: number
}

/** The PP last seen, by Pokémon and move. */
export type PpSeen = ReadonlyMap<string, Shown>

/** What the log has spent of each move of the party by now, and the most PP it takes. */
export type PpCounted = ReadonlyMap<string, { readonly spent: number; readonly most: number }>

/** The PP of a move now, or undefined for one that no request showed and no member lists. */
export type PpOf = (slot: number, move: number) => Pp | undefined

export const NO_PP_SEEN: PpSeen = new Map()

const keyOf = (slot: number, move: number): string => `${String(slot)}:${String(move)}`

export const lastPp = (seen: PpSeen, slot: number, move: number): Pp | undefined =>
  seen.get(keyOf(slot, move))

/** A member of the party as the count goes by it: its party slot, its index in the script's team
 * and the names of its moves in the request. */
export interface Counting {
  readonly slot: number
  readonly index: number
  readonly moves: readonly string[]
}

/** What the log has spent of the moves of `members`, in a battle of generation `gen`. */
export function countPp(members: readonly Counting[], spent: SpentPp, gen: number): PpCounted {
  const dex = Dex.forGen(gen)
  return new Map(
    members.flatMap(({ slot, index, moves }) => {
      const names = moves.map(requestNameOf)
      const counts = spent(index, names)
      return names.map((name, at) => {
        const key = keyOf(slot, requestMoveOf(name).number)
        return [key, { spent: counts[at] ?? 0, most: mostPp(dex.moves.get(name)) }] as const
      })
    }),
  )
}

/** The PP of each move now. */
export const ppNow =
  (seen: PpSeen, counted: PpCounted): PpOf =>
  (slot, move) => {
    const key = keyOf(slot, move)
    const last = seen.get(key)
    const now = counted.get(key)
    if (last === undefined) return now && { pp: now.most - now.spent, maxPp: now.most }
    const since = (now?.spent ?? last.spent) - last.spent
    return { pp: Math.max(0, Math.min(last.pp - since, last.maxPp)), maxPp: last.maxPp }
  }

/** `seen` with the PP that `request` shows for the moves of each place; `order` is the party slot
 * at each row of the request's list. */
export function ppAfter(
  seen: PpSeen,
  counted: PpCounted,
  request: Protocol.Request,
  order: readonly number[],
): PpSeen {
  if (request.requestType !== 'move') return seen
  const next = new Map(seen)
  request.active.forEach((active, place) => {
    const slot = order[place] ?? 0
    for (const shown of active?.moves ?? []) {
      if (!('maxpp' in shown)) continue
      const key = keyOf(slot, requestMoveOf(shown.name).number)
      const spent = counted.get(key)?.spent ?? 0
      next.set(key, { pp: shown.pp, maxPp: shown.maxpp, spent })
    }
  })
  return next
}
