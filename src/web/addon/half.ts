// What a Showdown half holds (`showdown.ts`), and how it writes its battle into its store: under a
// press of "Join my battle" and the tab's claim (`src/live/claim.ts`).

import { closedBy, holderOf, mayWrite, pressFor } from '../../live/claim'
import type { Claim } from '../../live/claim'
import { battleValue, RELAY_KEYS } from '../../live/relay'
import type { Relay } from '../../live/relay'
import type { Client } from './client'
import type { Teller } from './followed'
import type { Store } from './gm'
import type { Clock } from './showdown'
import { whenGone } from './tab-lock'
import type { TabLocks } from './tab-lock'

export interface Half {
  readonly store: Store
  readonly clock: Clock
  relay: Relay
  /** The tab's own ID, and when it received its battle's last join. */
  readonly tab: string
  joined: number
  client?: Client
  /** The browser's locks, if it has them; whether the tab holds its own; the tabs it waits for. */
  readonly locks?: TabLocks | undefined
  locked: boolean
  readonly awaited: Set<string>
  readonly teller: Teller
}

/** The time of the press of "Join my battle" that counts for the tab, or none. */
export const wantedAt = ({ store, clock, relay }: Half): number | undefined =>
  pressFor(store.get(RELAY_KEYS.wanted), store.get(RELAY_KEYS.battle), relay.room, clock.now())

/** The tab's claim under the press that counts, while it may write over `stored`; else none. */
export function heldClaim(half: Half, stored: unknown): Claim | undefined {
  const press = wantedAt(half)
  if (press === undefined) return undefined
  const { tab, joined, locked } = half
  const claim: Claim = { tab, joined, press, ...(locked && { locked }) }
  return mayWrite(stored, half.relay, claim) ? claim : undefined
}

/**
 * Waits for the lock of the tab that holds the battle, once per tab. A free lock says that tab is
 * gone, even when its `closed` never reached the store, so this one takes over as after a `closed`.
 * `held` is the value that kept this tab from writing; a `closed` one names nobody to wait for.
 */
function awaitHolder(half: Half, held: unknown): void {
  const holder = holderOf(held, half.relay)
  if (half.locks === undefined || holder === undefined || half.awaited.has(holder)) return
  half.awaited.add(holder)
  whenGone(half.locks, holder, () => {
    half.awaited.delete(holder)
    const stored = closedBy(half.store.get(RELAY_KEYS.battle), holder)
    if (stored !== undefined) write(half, stored)
  })
}

/**
 * Writes the battle under the tab's claim, or waits for the tab that holds it. `stored` is the value
 * the claim is held against: the one in the store, or that of a tab that is gone. An equal value
 * stays as it is, so a script manager that reports a tab's own write back as another tab's starts
 * no loop (`onBattle`).
 */
export function write(half: Half, stored = half.store.get(RELAY_KEYS.battle)): void {
  const battle = battleValue(half.relay)
  if (battle === undefined) return
  const claim = heldClaim(half, stored)
  if (claim === undefined) {
    awaitHolder(half, stored)
    return
  }
  const value = { ...battle, claim }
  // The manager keeps the values as JSON, which holds the keys in the order they were written.
  if (JSON.stringify(half.store.get(RELAY_KEYS.battle)) === JSON.stringify(value)) return
  half.store.set(RELAY_KEYS.battle, value)
}
