// The claim on the battle among the player's Showdown tabs (#178). Every Showdown tab of the battle
// hears every press in the game. Only the tab that received the battle's last join writes the
// battle and answers a choice, so one press sends one command; a reloaded or reopened tab takes the
// claim with its join, and a tab still in the battle takes it from one that closed or left, as soon
// as it hears that or finds that tab's lock free (`src/web/addon/showdown.ts`), with no message of
// its own client. Once no tab plays the battle, a tab that left it answers a choice with "no
// battle". A press of "Join my battle" counts for one battle and lapses with it. Pure: the
// add-on bundles this module.

import { isPress, isWanted, sameBattle, storedBattle } from './relay'
import type { BattleValue, Relay, RelayState } from './relay'

/** What a tab's writes claim: its own ID, the time of its battle's last join, and the press. */
export interface Claim {
  /** Drawn at the tab's start. */
  readonly tab: string
  /** When the tab received its battle's last join; 0 before any. */
  readonly joined: number
  /** The time of the press of "Join my battle" the tab writes under, from `irv-wanted`. */
  readonly press: number
  /** The tab holds its lock in the browser, which goes with it (`src/web/addon/tab-lock.ts`). */
  readonly locked?: true
}

/** The states in which a tab holds no battle another tab must leave alone. */
const LET_GO: ReadonlySet<RelayState> = new Set(['gone', 'closed', 'unknown-client'])

/** Whether a tab in `state` holds no battle: it closed, left, or found no client. */
export const hasLetGo = (state: RelayState): boolean => LET_GO.has(state)

const isClaim = (value: unknown): value is Claim =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Partial<Claim>).tab === 'string' &&
  typeof (value as Partial<Claim>).joined === 'number' &&
  typeof (value as Partial<Claim>).press === 'number'

/** Whether `mine` comes after `theirs`: a later join, or at the same time an ID as great or greater. */
const outranks = (mine: Claim, theirs: Claim): boolean =>
  mine.joined === theirs.joined ? mine.tab >= theirs.tab : mine.joined > theirs.joined

/**
 * The stored battle written under `press`, or none when the store holds no battle or one of an
 * earlier press; `newer` when a later press wrote it, which the tab has not heard yet.
 */
function storedUnder(stored: unknown, press: number): BattleValue | 'newer' | undefined {
  const value = storedBattle(stored)
  const theirs = isClaim(value?.claim) ? value.claim.press : press
  if (value === undefined || theirs < press) return undefined
  return theirs > press ? 'newer' : value
}

/** Whether the stored battle took its press: its room with a message, or a state still in play. */
const tookPress = ({ room, messages, state }: BattleValue): boolean =>
  room !== undefined && (messages.length > 0 || !LET_GO.has(state))

/**
 * The time of the press of "Join my battle" in `wanted` that counts at `now` for a tab in `room`, or
 * none: a press waits two hours for a battle, and past them it holds for the battle it took, the one
 * `stored` holds under it.
 */
export function pressFor(
  wanted: unknown,
  stored: unknown,
  room: string | undefined,
  now: number,
): number | undefined {
  if (isWanted(wanted, now)) return wanted.at
  if (!isPress(wanted, now) || room === undefined) return undefined
  const value = storedBattle(stored)
  const claim = sameBattle(value?.room, room) ? value?.claim : undefined
  const took = isClaim(claim) && claim.press === wanted.at
  return took ? wanted.at : undefined
}

/** A tab whose battle ended or went, or whose page closed: it writes nothing but that battle. */
const isOver = ({ ended, state }: Relay): boolean => ended || state === 'gone' || state === 'closed'

/**
 * Whether a tab with `relay` and `claim` may write over `stored`, the value in `irv-battle`, and
 * answer a choice. Of two tabs of the same battle the one with the later join writes, and a tab
 * that plays on takes over from one that closed or left the battle. A press
 * belongs to the first battle written under it, through its end or the close of its tabs, so a tab
 * of another battle waits for the next press. A tab whose battle is over never takes a press.
 */
export function mayWrite(stored: unknown, relay: Relay, claim: Claim): boolean {
  const value = storedUnder(stored, claim.press)
  if (value === 'newer') return false
  if (value === undefined) return !isOver(relay)
  if (!sameBattle(value.room, relay.room)) return !isOver(relay) && !tookPress(value)
  if (LET_GO.has(value.state) && !isOver(relay)) return true
  return !isClaim(value.claim) || outranks(claim, value.claim)
}

/**
 * The tab that keeps a tab with `relay` from writing its battle and holds its lock, or none: once
 * that lock is free, the tab is gone, whether its last write came or not.
 */
export function holderOf(stored: unknown, relay: Relay): string | undefined {
  const value = storedBattle(stored)
  if (value === undefined || !sameBattle(value.room, relay.room)) return undefined
  if (LET_GO.has(value.state)) return undefined
  return isClaim(value.claim) && value.claim.locked === true ? value.claim.tab : undefined
}

/** The stored battle as `tab` would have left it with its last write, or none when another tab
 * wrote it since. */
export function closedBy(stored: unknown, tab: string): BattleValue | undefined {
  const value = storedBattle(stored)
  return value?.claim?.tab === tab ? { ...value, state: 'closed' } : undefined
}

/**
 * Whether a tab that left the battle of `room` may answer a choice under `press`: it wrote the
 * stored battle itself, or the tab that did plays it no more.
 */
export function mayAnswerLeft(
  stored: unknown,
  room: string | undefined,
  tab: string,
  press: number,
): boolean {
  const value = storedUnder(stored, press)
  if (value === undefined || value === 'newer' || !sameBattle(value.room, room)) return false
  return value.claim?.tab === tab || LET_GO.has(value.state)
}

/**
 * Whether a tab may have the client leave its battle and join it again under `press`: the press
 * took no other battle. A reloaded or reopened tab of the battle the press took asks too, since its
 * claim outranks the old tab's only once that join comes back.
 */
export function mayRejoin(stored: unknown, relay: Relay, press: number): boolean {
  const value = storedUnder(stored, press)
  if (value === 'newer') return false
  return value === undefined || sameBattle(value.room, relay.room) || !tookPress(value)
}
