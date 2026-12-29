// The pick the player made among Showdown's own buttons (#247). The add-on learns that there is one
// and never which: its wrapper on the client's `send` (../web/addon/client.ts) passes on `picked`
// or `undone` alone. The relay keeps the request that pick answers, for the game's page to say so,
// and the request whose pick the player took back, which may have been the game's (#260). Showdown
// answers a Cancel that worked with nothing, and one that it refuses with an error: then the pick
// stands again. Pure: the add-on bundles this module, so no dex and no protocol library here.

import type { LogLine } from '../script/lines'
import type { Relay } from './relay'

/** All that leaves the wrapper: the player sent a move or a switch, or took the pick back. */
export type OwnWord = 'picked' | 'undone'

/** `replaced`: the add-on sent the game's pick, in place of any before it. */
export type PickWord = OwnWord | 'replaced'

/** The request a pick of the player's own answers, and the join it was made after: a join brings
 * the request again, and the server may hold no pick then. */
export interface OwnPick {
  readonly request: number
  readonly join: number
}

/** The player's last Cancel: its request, and the player's own pick that it took back, if any. */
export interface TakenBack extends OwnPick {
  readonly own: OwnPick | undefined
  /** The player pressed Cancel again before anything answered the first one. */
  readonly again?: true
}

/** Showdown's answers to a cancel or a change it does not take: the choice it holds stands. */
const CHOICE_STANDS = /^\[\w+ choice\] (?:Can't undo|Sorry, too late|There's nothing to)/

/** What the text of Showdown's `|error|` says of the choice it holds: refused, or that it stands;
 * none for a room's other errors. It does not say whose choice, so it goes for the player's too. */
export function judged(error: string): 'refused' | 'stands' | undefined {
  if (!/^\[\w+ choice\]/.test(error)) return undefined
  return CHOICE_STANDS.test(error) ? 'stands' : 'refused'
}

/** The request of `pick` while it is open in the join that the pick was made after, or none. */
function openRequest(relay: Relay, pick: OwnPick | undefined): number | undefined {
  const { requestId, joins, ended, state, rejoin } = relay
  if (pick === undefined || pick.request !== requestId || pick.join !== joins) return undefined
  return !ended && state === 'playing' && rejoin === undefined ? pick.request : undefined
}

/** The open request that the player's own pick answers, or none. */
export const ownRequest = (relay: Relay): number | undefined => openRequest(relay, relay.own)

/** The open request whose pick the player took back on Showdown, or none. */
export const undoneRequest = (relay: Relay): number | undefined => openRequest(relay, relay.undone)

/** Behind the kind of the server's line that tells a joining player the choice it holds. */
const HELD_CHOICE = /(?<=(?:^|\n)\|sentchoice\|)[^\n]+/g

/** The server's message without the choice it holds for the player: the line stays, which says that
 * there is one, and which it is stays in the Showdown tab (#270). */
export const withoutChoice = (body: string): string => body.replace(HELD_CHOICE, '')

type Picks = Pick<Relay, 'own' | 'undone'>

/** The player's pick and Cancel after a message of the battle. */
export function picksAfter({ own, undone }: Relay, lines: readonly LogLine[]): Picks {
  let picks: Picks = { own, undone }
  for (const { key, text } of lines) {
    const says = key === '|error|' ? judged(text.slice(key.length)) : undefined
    if (says === 'refused') picks = { own: undefined, undone: undefined }
    // After two Cancels it answers the second one, and the first one worked.
    if (picks.undone?.again && text.includes("There's nothing to cancel")) continue
    if (says === 'stands' && picks.undone) picks = { own: picks.undone.own, undone: undefined }
  }
  return picks
}

/** The relay with no pick and no Cancel of the player's, or the same one when it has neither. */
const without = (relay: Relay): Relay =>
  relay.own === undefined && relay.undone === undefined
    ? relay
    : { ...relay, own: undefined, undone: undefined }

/** The relay after the player's Cancel. It counts whatever the tab knows of the pick, since the
 * game's may have gone out before a reload of the tab; the game's page knows its own picks. */
function takenBack(relay: Relay, request: number): Relay {
  const { undone } = relay
  if (undone !== undefined && undoneRequest(relay) !== undefined) {
    return undone.again ? relay : { ...relay, undone: { ...undone, again: true } }
  }
  const own = ownRequest(relay) === undefined ? undefined : relay.own
  return { ...relay, own: undefined, undone: { request, join: relay.joins, own } }
}

/**
 * The relay after a word of the wrapper, or the same relay when nothing changes. A pick or a Cancel
 * made while the client is `offline` does not count: the client keeps it for later, when its turn
 * may be over.
 */
export function ownPicked(relay: Relay, word: PickWord, offline = false): Relay {
  const { requestId, joins } = relay
  if (word === 'picked') {
    if (offline || requestId === undefined || ownRequest(relay) !== undefined) return relay
    return { ...relay, own: { request: requestId, join: joins }, undone: undefined }
  }
  const counts = word === 'undone' && !offline && requestId !== undefined
  return counts ? takenBack(relay, requestId) : without(relay)
}

/** Whether a game's page says that the player picked on Showdown: the pick `own` answers the
 * request `open`, and the game handed out no pick for it (`handed`), whose menu is gone then. */
export const ownStands = (
  own: number | undefined,
  open: number | undefined,
  handed: number | undefined,
): boolean => own !== undefined && own === open && own !== handed
