// The PP of the player's party (#230, #271). Showdown's requests show them for the Pokémon in place
// alone, and none for a move it is locked into or for the stand-in of a recharge turn. So the PP of
// a move now are the ones last shown, less what the log has spent since (../live/spent-pp.ts), and
// with none shown its most less all that the log has spent. A Pokémon goes by its party slot, which
// the order of the request's list gives at its place, and a move by the expansion's number. What a
// Pokémon copied by Transform counts apart, for as long as it is a copy: the same move of its own
// keeps its PP.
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

/** What the log has spent of a move by now, the most PP it takes, and whether Transform copied it. */
interface Counted {
  readonly spent: number
  readonly most: number
  readonly copied: boolean
}

/** The count of each move of the party. */
export type PpCounted = ReadonlyMap<string, Counted>

/** The most PP of a move that Transform copied. */
const COPIED_PP = 5

/** The PP of a move now, or undefined for one that no request showed and no member lists. */
export type PpOf = (slot: number, move: number) => Pp | undefined

export const NO_PP_SEEN: PpSeen = new Map()

const keyOf = (slot: number, move: number): string => `${String(slot)}:${String(move)}`

/** The key of a copied move's PP beside those of the Pokémon's own. */
const COPIED = ':copied'
const seenKey = (key: string, counted: PpCounted): string =>
  counted.get(key)?.copied === true ? `${key}${COPIED}` : key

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
      const ofCopy = spent.copied?.(index, names)
      const counts = ofCopy ?? spent(index, names)
      const copied = ofCopy !== undefined
      return names.map((name, at) => {
        const key = keyOf(slot, requestMoveOf(name).number)
        const own = mostPp(dex.moves.get(name))
        const most = copied ? Math.min(COPIED_PP, own) : own
        return [key, { spent: counts[at] ?? 0, most, copied }] as const
      })
    }),
  )
}

/** The PP of each move now. */
export const ppNow =
  (seen: PpSeen, counted: PpCounted): PpOf =>
  (slot, move) => {
    const key = keyOf(slot, move)
    const last = seen.get(seenKey(key, counted))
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
  // What a copy had is gone with it.
  const stays = ([key]: readonly [string, Shown]) =>
    !key.endsWith(COPIED) || counted.get(key.slice(0, -COPIED.length))?.copied === true
  const next = new Map([...seen].filter(stays))
  request.active.forEach((active, place) => {
    const slot = order[place] ?? 0
    for (const shown of active?.moves ?? []) {
      if (!('maxpp' in shown)) continue
      const key = keyOf(slot, requestMoveOf(shown.name).number)
      const spent = counted.get(key)?.spent ?? 0
      next.set(seenKey(key, counted), { pp: shown.pp, maxPp: shown.maxpp, spent })
    }
  })
  return next
}
