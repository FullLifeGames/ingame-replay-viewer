// The claim on the battle among the player's Showdown tabs (#178). Every Showdown tab of the battle
// hears every press in the game. Only the tab that received the battle's last join writes the
// battle and answers a choice, so one press sends one command; a reloaded or reopened tab takes the
// claim with its join. Pure: the add-on bundles this module.

import { storedBattle } from './relay'
import type { Relay, RelayState } from './relay'

/** What a tab's writes claim: its own ID and the time of its battle's last join. */
export interface Claim {
  /** Drawn at the tab's start. */
  readonly tab: string
  /** When the tab received its battle's last join; 0 before any. */
  readonly joined: number
}

/** The states in which a tab holds no battle another tab must leave alone. */
const LET_GO: ReadonlySet<RelayState> = new Set(['gone', 'closed', 'unknown-client'])

const isClaim = (value: unknown): value is Claim =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Partial<Claim>).tab === 'string' &&
  typeof (value as Partial<Claim>).joined === 'number'

/** Whether `mine` comes after `theirs`: a later join, or at the same time an ID as great or greater. */
const outranks = (mine: Claim, theirs: Claim): boolean =>
  mine.joined === theirs.joined ? mine.tab >= theirs.tab : mine.joined > theirs.joined

/**
 * Whether a tab with `relay` and `claim` may write over `stored`, the value in `irv-battle`, and
 * answer a choice. Of two tabs of the same battle the one with the later join writes; a tab of
 * another battle writes nothing while the stored battle plays. A tab whose battle ended writes
 * nothing but that battle, so it never takes the next press of "Join my battle".
 */
export function mayWrite(stored: unknown, relay: Relay, claim: Claim): boolean {
  const value = storedBattle(stored)
  if (value === undefined) return !relay.ended
  if (value.room !== relay.room) return !relay.ended && LET_GO.has(value.state)
  return !isClaim(value.claim) || outranks(claim, value.claim)
}
