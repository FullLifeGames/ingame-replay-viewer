// The player's first request of the battle, kept for a reload of the Showdown tab (#260): the server
// sends the whole log again, and the request of now alone. The game's page keeps the first request
// for a move, and Team Preview's, in its frame's `sessionStorage`, which a browser keeps for as long
// as the tab lives, a reload included. It is one key for one battle: the battle's end takes it away,
// and so does the next battle. A store that refuses leaves the page without it, which then reads the
// start from the log (../../live/first-request.ts).
import type { Protocol } from '@pkmn/protocol'

import type { LiveBattle } from '../../live/battle.ts'
import { hasEnded } from '../../live/battle.ts'
import { isLate } from '../../live/first-request.ts'
import { isRecord, sameBattle } from '../../live/relay.ts'

const FIRST_KEY = 'irv-room-first'

/** The part of the browser's Storage that this uses. */
export interface FirstStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** The requests kept of one battle. */
interface FirstRequests {
  readonly preview?: Protocol.Request
  readonly first?: Protocol.Request
}

export interface FirstKept {
  /** What is kept of the battle in `room`. */
  read(room: string): FirstRequests
  /** Keeps Team Preview's request, or the first one for a move, of the battle in `room`. */
  keep(room: string, request: Protocol.Request): void
  drop(): void
}

/** `value` as a request of the kind `type`. */
const requestIn = (value: unknown, type: Protocol.Request['requestType']) =>
  isRecord(value) && value.requestType === type ? (value as unknown as Protocol.Request) : undefined

/** The memory over `store`, a function since reading `sessionStorage` itself may throw. */
export function firstKept(store: () => FirstStore): FirstKept {
  const read = (room: string): FirstRequests => {
    try {
      const kept: unknown = JSON.parse(store().getItem(FIRST_KEY) ?? 'null')
      if (!isRecord(kept) || typeof kept.room !== 'string') return {}
      if (!sameBattle(kept.room, room)) return {}
      const preview = requestIn(kept.preview, 'team')
      const first = requestIn(kept.first, 'move')
      return { ...(preview && { preview }), ...(first && { first }) }
    } catch {
      return {}
    }
  }
  return {
    read,
    keep: (room, request) => {
      const kept = read(room)
      const type = request.requestType
      const next =
        type === 'team'
          ? { ...kept, preview: request }
          : { ...kept, ...(type === 'move' && { first: kept.first ?? request }) }
      try {
        store().setItem(FIRST_KEY, JSON.stringify({ room, ...next }))
      } catch {
        // A reload then reads the start from the log.
      }
    },
    drop: () => {
      try {
        store().removeItem(FIRST_KEY)
      } catch {
        // A store that refuses holds nothing either.
      }
    },
  }
}

/** Keeps of `battle` what a page after a reload needs, as each message comes, since the game file may
 * come turns later. The first request is kept as it arrives: one of a late battle is the request of
 * now, and `keep` holds on to the first. The battle's end lets it go. */
export function keepFirst(kept: FirstKept, room: string, battle: LiveBattle): void {
  const { request, log } = battle
  const first = request?.requestType === 'move' && log.includes('|turn|1\n') && !isLate(battle)
  if (request?.requestType === 'team' || first) kept.keep(room, request)
  if (hasEnded(log)) kept.drop()
}
