// The pick the player made among Showdown's own buttons (#247). The add-on learns that there is one
// and never which: its wrapper on the client's `send` (../web/addon/client.ts) passes on `picked`
// or `undone` alone. The relay keeps the request that pick answers, for the game's page to say so,
// and the request whose pick the player took back, which may have been the game's (#260). Showdown
// answers a Cancel that worked with nothing, and one that it refuses with an error: then the pick
// stands again. Pure: the add-on bundles this module, so no dex and no protocol library here.

import type { LogLine } from '../script/lines'
import type { BattleValue, Relay } from './relay'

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

/** The open request whose pick the server held at the tab's join, or none once the player took it
 * back or another pick came after it. */
export const heldRequest = (relay: Relay): number | undefined =>
  undoneRequest(relay) === undefined ? openRequest(relay, relay.held) : undefined

/** Behind the kind of the server's line that tells a joining player the choice it holds. */
const HELD_CHOICE = /(?<=(?:^|\n)\|sentchoice\|)[^\n]+/g

/** The text of an `|error|` line on a choice, its kind first. */
const CHOICE_ERROR = /(?<=(?:^|\n)\|error\|)(\[\w+ choice\])[^\n]*/g

/** Whether the add-on's last word for the open request is that it sent the game's pick, so that
 * Showdown's next refusal answers that one. */
const gamePicked = (relay: Relay): boolean =>
  openRequest(relay, relay.game) !== undefined && undoneRequest(relay) === undefined

/**
 * The server's message as it leaves the Showdown tab, with no word on which pick the player made
 * there (#270). Of the choice that the server holds the bare line stays, which says that there is
 * one. A refused pick of the game's keeps its reason, for the game to say. Any other refusal keeps
 * its kind alone, since the reason can name the move or the Pokémon: the player may have typed the
 * choice, or picked in another tab, and the add-on saw neither. `relay` is the one before the
 * message, since a refusal ends the pick.
 */
export function withoutPick(relay: Relay, body: string): string {
  const told = body.replace(HELD_CHOICE, '')
  if (gamePicked(relay)) return told
  return told.replace(CHOICE_ERROR, (text, kind: string) =>
    judged(text) === 'refused' ? kind : text,
  )
}

type Picks = Pick<Relay, 'own' | 'undone' | 'held' | 'game'>

const NO_PICKS: Picks = { own: undefined, undone: undefined, held: undefined, game: undefined }

/** The picks and the Cancel after Showdown's `error`, the text behind the line's kind. */
function picksJudged(picks: Picks, error: string): Picks {
  const says = judged(error)
  if (says === 'refused') return NO_PICKS
  // After two Cancels it answers the second one, and the first one worked.
  if (picks.undone?.again && error.includes("There's nothing to cancel")) return picks
  if (says !== 'stands' || picks.undone === undefined) return picks
  return { ...picks, own: picks.undone.own, undone: undefined }
}

/** The picks and the Cancel that a relay holds after a message of the battle; its request and its
 * join are those after the message. */
export function picksAfter(relay: Relay, lines: readonly LogLine[]): Picks {
  const { own, undone, held, game, requestId, joins } = relay
  let picks: Picks = { own, undone, held, game }
  for (const { key, text } of lines) {
    if (key === '|error|') picks = picksJudged(picks, text.slice(key.length))
    if (key !== '|sentchoice|' || requestId === undefined) continue
    picks = { ...picks, held: { request: requestId, join: joins } }
  }
  return picks
}

/** The relay with no pick and no Cancel, or the same one when it has none. */
const without = (relay: Relay): Relay =>
  [relay.own, relay.undone, relay.held, relay.game].every((pick) => pick === undefined)
    ? relay
    : { ...relay, ...NO_PICKS }

/** The relay after the add-on sent the game's pick for the open request. */
function replaced(relay: Relay, request: number): Relay {
  if (gamePicked(relay)) return relay
  return { ...relay, ...NO_PICKS, game: { request, join: relay.joins } }
}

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
    const own = { request: requestId, join: joins }
    return { ...relay, ...NO_PICKS, own }
  }
  if (offline || requestId === undefined) return without(relay)
  return word === 'undone' ? takenBack(relay, requestId) : replaced(relay, requestId)
}

/** Where a pick was made that stands for the open request. It is `unknown` for one that the server
 * held at the tab's join: before a reload the player may have picked in the game (#270). */
export type PickPlace = 'showdown' | 'unknown'

/** The pick that stands: its request, and where the player made it. */
export interface StandingPick {
  readonly request: number
  readonly place: PickPlace
}

type Standing = 'own' | 'held' | 'undone'

/** The pick that stands by the add-on's value: the one that it saw go out on Showdown (`own`), else
 * the one that the server held at the join (`held`), unless the player took that back since. */
export function standingPick({
  own,
  held,
  undone,
}: { readonly [Key in Standing]?: BattleValue[Key] | undefined }): StandingPick | undefined {
  if (own !== undefined) return { request: own, place: 'showdown' }
  return held === undefined || held === undone ? undefined : { request: held, place: 'unknown' }
}

/** Whether a game's page says that a pick stands: the pick `own` answers the
 * request `open`, and the game handed out no pick for it (`handed`), whose menu is gone then. */
export const ownStands = (
  own: number | undefined,
  open: number | undefined,
  handed: number | undefined,
): boolean => own !== undefined && own === open && own !== handed
