// What the player picked in the game's menus, as the answer Showdown expects to its request.

import type { Protocol } from '@pkmn/protocol'

import {
  aimsAt,
  forcedReason,
  leadReason,
  placeReason,
  placesOf,
  type RequestOf,
  turnReason,
} from './answer-places.ts'
import type { Gimmick } from './answer-gimmick.ts'

export { gimmickTaken, type Gimmick, offerOf } from './answer-gimmick.ts'
export { aimsAt, aimsOf, asksPlace, mayStayEmpty, placeReason, placesOf } from './answer-places.ts'

/** What the player picked: a move or a team member, by its place in the request, from 0. */
export interface PlayerPick {
  readonly kind: 'move' | 'switch' | 'lead'
  readonly slot: number
  /** The gimmick a move pick also takes. */
  readonly gimmick?: Gimmick
}

/** What the player picked for one place of the side, the left one first. */
export type PlacePick =
  | (PlayerPick & {
      /** Where a move aims, as Showdown counts it: the foes 1 and 2 from its first place on, the
       * player's own places -1 and -2. */
      readonly target?: number
    })
  /** Nobody acts there: the Pokémon fainted, or the request asks the place for nobody. */
  | { readonly kind: 'pass' }

/** Why a pick has no answer. A word, since each game prints its own text. */
type Reason =
  /** A revival takes a fainted Pokémon alone. */
  | 'able'
  | 'absent'
  | 'active'
  | 'disabled'
  | 'double'
  | 'fainted'
  /** The pick takes a gimmick and the request offers none, or an earlier place took it. */
  | 'gimmick'
  /** The request lists fewer moves than the Pokémon knows, as during Outrage. */
  | 'locked'
  /** The request asks for another kind of pick. */
  | 'other'
  | 'trapped'
  /** The other player decides. */
  | 'wait'

/** Why one place's pick has no answer: `answerTo`'s reasons and three more. */
export type PlaceReason =
  | Exclude<Reason, 'double'>
  /** The place needs a pick and has none. */
  | 'none'
  /** The move needs another target, or takes none. */
  | 'target'
  /** The Pokémon already comes in at the other place. */
  | 'twice'

function reasonOf(request: Protocol.Request, pick: PlayerPick): Reason | undefined {
  if (placesOf(request) > 1) return 'double'
  switch (request.requestType) {
    case 'move':
      return turnReason(request, pick)
    case 'switch':
      return forcedReason(request, pick)
    case 'team':
      return leadReason(request, pick)
    case 'wait':
      return 'wait'
  }
}

const WORDS = { move: 'move', switch: 'switch', lead: 'team' }

/** A pick's words, without the request's ID. */
function wordsOf(pick: PlacePick): string {
  if (pick.kind === 'pass') return 'pass'
  const target = pick.target === undefined ? '' : ` ${String(pick.target)}`
  const gimmick = pick.gimmick === undefined ? '' : ` ${pick.gimmick}`
  return `${WORDS[pick.kind]} ${String(pick.slot + 1)}${target}${gimmick}`
}

/**
 * The answer with its request's ID (`move 2|7`), or why there is none. It names a move by its place:
 * `Protocol.parseRequest` writes Hidden Power's ID with the type, which Showdown does not take. The
 * request for Team Preview does not say whether the battle is a double, so a double's has an answer.
 */
export function answerTo(
  request: Protocol.Request,
  pick: PlayerPick,
): { choice: string } | { reason: Reason } {
  const reason = reasonOf(request, pick)
  if (reason !== undefined) return { reason }
  return { choice: `${wordsOf(pick)}|${String(request.rqid)}` }
}

/** Whether the move in `slot` of the request's `place` aims at the ally alone: Helping Hand, the
 * moves that cannot take the user's own place. */
export function aimsAtAllyOnly(
  request: RequestOf<'move'>,
  place: number,
  slot: number,
  gimmick?: Gimmick,
): boolean {
  const aims = aimsAt(request, place, slot, gimmick)
  return aims.length > 0 && aims.every((aim) => aim < 0 && aim !== -(place + 1))
}

const PASS: PlacePick = { kind: 'pass' }

/**
 * The answer for the whole side, from a pick for each place (`move 1 2, switch 4|7`), or the first
 * place whose pick has none and why. Showdown takes a target for a move that asks for one and no
 * target for another. A single's answer reads as `answerTo` writes it.
 */
export function answerAll(
  request: Protocol.Request,
  picks: readonly PlacePick[],
): { choice: string } | { reason: PlaceReason; place: number } {
  const count = Math.max(placesOf(request), picks.length)
  const all = Array.from({ length: count }, (_, place) => picks[place] ?? PASS)
  const reasons = all.map((_, place) => placeReason(request, picks, place))
  const place = reasons.findIndex((reason) => reason !== undefined)
  const reason = reasons[place]
  if (reason !== undefined) return { reason, place }
  return { choice: `${all.map(wordsOf).join(', ')}|${String(request.rqid)}` }
}
