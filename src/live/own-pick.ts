// The pick the player made among Showdown's own buttons (#247). The add-on learns that there is one
// and never which: its wrapper on the client's `send` (../web/addon/client.ts) passes on `picked`
// or `undone` alone. The relay keeps the request that pick answers, for the game's page to say so.
// Pure: the add-on bundles this module.

import type { LogLine } from '../script/lines'
import type { Relay } from './relay'

/** All that leaves the wrapper: the player sent a move or a switch, or took the pick back. */
export type OwnWord = 'picked' | 'undone'

/** The request a pick of the player's own answers, and the join it was made after: a join brings
 * the request again, and the server may hold no pick then. */
export interface OwnPick {
  readonly request: number
  readonly join: number
}

/** Showdown's refusal of a choice. It does not say whose, so it takes the player's own along. */
const REFUSAL = /^\|error\|\[(?:Invalid|Unavailable) choice\]/

export const refusesPick = (lines: readonly LogLine[]): boolean =>
  lines.some(({ text }) => REFUSAL.test(text))

/** The open request that the player's own pick answers, or none. */
export function ownRequest(relay: Relay): number | undefined {
  const { own, requestId, joins, ended, state, rejoin } = relay
  if (own === undefined || own.request !== requestId || own.join !== joins) return undefined
  return !ended && state === 'playing' && rejoin === undefined ? own.request : undefined
}

/**
 * The relay after a word of the wrapper, or the same relay when nothing changes. A pick made while
 * the client is `offline` does not count: the client keeps it for later, when its turn may be over.
 */
export function ownPicked(relay: Relay, word: OwnWord, offline = false): Relay {
  if (word === 'undone') return relay.own === undefined ? relay : { ...relay, own: undefined }
  const { requestId, joins } = relay
  if (offline || requestId === undefined || ownRequest(relay) !== undefined) return relay
  return { ...relay, own: { request: requestId, join: joins } }
}

/** Whether a game's page says that the player picked on Showdown: the pick `own` answers the
 * request `open`, and the game handed out no pick for it (`handed`), whose menu is gone then. */
export const ownStands = (
  own: number | undefined,
  open: number | undefined,
  handed: number | undefined,
): boolean => own !== undefined && own === open && own !== handed
