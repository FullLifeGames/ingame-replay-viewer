// The round of picks for one request in Emerald's live play (#251). The game asks one Pokémon after
// the other, and the page keeps the picks until every asked place has one, then sends one answer. A
// single's round has one pick. `nextStep` says what follows a menu's end, by Showdown's own rules
// in src/live/answer.ts. `roundAt` holds the picks back from every other request: a kept pick
// stands for the decision it was made for and for no later one.
import type { Protocol } from '@pkmn/protocol'

import { askedPlace } from '../../gen3/live-choose'
import { answerAll, type PlacePick, placeReason } from '../../live/answer'
import type { LiveBattle } from '../../live/battle'
import { SAID } from '../practice/live-said'

/** The picks made so far for one request. */
export interface Round {
  readonly request: Protocol.Request
  /** The battle's log at the request. */
  readonly log: string
  /** The picks of the places before the one to ask, the left one first; a place that is not asked
   * passes. */
  readonly picks: readonly PlacePick[]
}

/** How the player ended a menu: with a pick for its place, which passes where the place stays empty,
 * with B back to the first Pokémon, or with nothing to send, for which Emerald may print `line`. */
export type MenuEnd =
  { readonly pick: PlacePick } | { readonly back: true } | { readonly line: string | undefined }

/** What follows: the whole answer for Showdown, or the next menu, for the place after `picks`. */
export type RoundStep =
  | { readonly choice: string }
  | { readonly picks: readonly PlacePick[]; readonly line?: string | undefined }

const PASS: PlacePick = { kind: 'pass' }

/** What follows the end of the menu that asked `place` in `round`. A pick with no answer opens the
 * same menu again and says why; the picks before it stay. */
export function nextStep({ request, picks }: Round, place: number, end: MenuEnd): RoundStep {
  if ('back' in end) return { picks: [] }
  if ('line' in end) return { picks, line: end.line }
  const before = Array.from({ length: place }, (_, at) => picks[at] ?? PASS)
  const all = [...before, end.pick]
  const reason = placeReason(request, all, place)
  if (reason !== undefined) return { picks, line: SAID.reasons[reason] }
  if (askedPlace(request, all.length, all) !== undefined) return { picks: all }
  const answer = answerAll(request, all)
  return 'reason' in answer ? { picks: [], line: SAID.reasons[answer.reason] } : answer
}

/** `request` without the ID that the server counts up. */
const decisionOf = (request: Protocol.Request): string => JSON.stringify({ ...request, rqid: 0 })

/** The picks of `last` that stand for the open `request`: all of them while it is the same request
 * or the server sent the same decision again at the same log, else none. */
function keptPicks(last: Round, request: Protocol.Request, log: string): readonly PlacePick[] {
  if (last.request.rqid === request.rqid) return last.picks
  const same = last.log === log && decisionOf(last.request) === decisionOf(request)
  return same ? last.picks : []
}

/** The round of the battle's open request, or undefined while none is open. `last` is the round of
 * the menu to open, or of the open menu when the server sends a request anew. */
export function roundAt(
  { request, log }: Pick<LiveBattle, 'request' | 'log'>,
  last: Round | undefined,
): Round | undefined {
  if (request === undefined) return undefined
  return { request, log, picks: last === undefined ? [] : keptPicks(last, request, log) }
}
