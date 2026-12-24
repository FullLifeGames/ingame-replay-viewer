// The add-on's half in the player's Showdown tab. It hooks the client's own `receive`, keeps the
// messages of the battle it follows (`src/live/follow.ts`), writes them for our page once the
// player pressed "Join my battle", and hands each choice of our page to the client's own `send`, as
// it does the leave and the join that bring the player's own battle after a guest's join. Past its
// start it runs on no timer: that another tab is gone it learns from the store or from that tab's
// lock (`tab-lock.ts`).
//
// A tab runs this half twice (`start.ts`): on the manager's store for the live page in a second tab,
// and on the tab's own store for the page in the battle room. Each has its own relay, ID, lock and
// wrapper on `receive`; what one of them may do alone in the tab is in `tab-rejoin.ts`. What a half
// tells of the battle it follows (`followed`) stays inside the tab and writes into no store, so
// ADR 0011 holds in both: nothing of a battle enters a store before that store holds `irv-wanted`.

import {
  closedBy,
  hasLetGo,
  holderOf,
  mayAnswerLeft,
  mayRejoin,
  mayWrite,
  pressFor,
} from '../../live/claim'
import type { Claim } from '../../live/claim'
import { followedOf, missedJoin, rejoinOf, relayed } from '../../live/follow'
import {
  battleValue,
  closing,
  commandFor,
  NO_RELAY,
  pressOf,
  RELAY_KEYS,
  reopened,
} from '../../live/relay'
import type { Relay } from '../../live/relay'
import {
  battleOfClient,
  CLIENT_PAGE,
  clientOf,
  isOffline,
  userOfClient,
  wrapReceive,
} from './client'
import type { Client, ShowdownWindow } from './client'
import type { Store } from './gm'
import { teller } from './followed'
import type { Followed, Teller } from './followed'
import { keepLock, whenGone } from './tab-lock'
import type { TabLocks } from './tab-lock'
import { noteRejoin, withTabRejoin } from './tab-rejoin'

export interface Clock {
  now(): number
  /** Calls `tick` every `ms` until the returned function stops it. */
  every(ms: number, tick: () => void): () => void
}

/** The client's object appears after the add-on starts: it looks this often, and this long. */
const LOOK_EVERY = 20
const LOOK_FOR = 10_000

interface Half {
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
const wantedAt = ({ store, clock, relay }: Half): number | undefined =>
  pressFor(store.get(RELAY_KEYS.wanted), store.get(RELAY_KEYS.battle), relay.room, clock.now())

/** The tab's claim under the press that counts, while it may write over `stored`; else none. */
function heldClaim(half: Half, stored: unknown): Claim | undefined {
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
function write(half: Half, stored = half.store.get(RELAY_KEYS.battle)): void {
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

/**
 * Has the client leave its battle and join it again, once, when it joined as a guest and got the
 * watcher's battle or missed its join (`src/live/follow.ts`). Only under a press of "Join my
 * battle" that counts and took no other battle, as with every command the add-on sends.
 */
function rejoin(half: Half): void {
  const { client } = half
  if (client === undefined) return
  half.relay = withTabRejoin(client, half.relay)
  const press = wantedAt(half)
  if (press === undefined) return
  if (!mayRejoin(half.store.get(RELAY_KEYS.battle), half.relay, press)) return
  const { relay, commands } = rejoinOf(half.relay)
  half.relay = relay
  if (relay.rejoin === 'sent' && relay.room !== undefined) noteRejoin(client, relay.room)
  for (const command of commands) client.send(command.text, command.room)
}

function change(half: Half, relay: Relay): void {
  if (relay === half.relay) return
  if (relay.joins !== half.relay.joins) half.joined = half.clock.now()
  half.relay = relay
  write(half)
  rejoin(half)
  half.teller.tell()
}

/**
 * A press of "Join my battle" lets the battle out and starts the press count anew: the join deleted
 * the last choice, and our page counts from 1 again. Its deletion takes everything back.
 */
function onWanted(half: Half, value: unknown): void {
  if (value !== undefined) {
    half.relay = { ...half.relay, press: 0 }
    write(half)
    rejoin(half)
    return
  }
  for (const key of [RELAY_KEYS.battle, RELAY_KEYS.choice, RELAY_KEYS.sent]) half.store.remove(key)
}

/**
 * Whether a tab that left its battle answers the choice in `value`: under a press of "Join my
 * battle" that counts, while no other tab plays the battle, and while the choice has no answer, so
 * of several such tabs one answers.
 */
function answersLeft(half: Half, value: unknown): boolean {
  const press = wantedAt(half)
  if (press === undefined || pressOf(half.store.get(RELAY_KEYS.sent)) >= pressOf(value))
    return false
  return mayAnswerLeft(half.store.get(RELAY_KEYS.battle), half.relay.room, half.tab, press)
}

/**
 * A press in the game's menu: one command at most, none while the client is offline, and the answer
 * for our page. A tab that follows no battle of the player's answers nothing, and one that left the
 * battle stays silent while another tab plays it, so it never writes over the answer of that tab.
 */
function onChoice(half: Half, value: unknown): void {
  if (value === undefined || battleValue(half.relay) === undefined) return
  const answers =
    half.relay.state === 'gone'
      ? answersLeft(half, value)
      : heldClaim(half, half.store.get(RELAY_KEYS.battle)) !== undefined
  if (!answers) return
  const { relay, command, sent } = commandFor(half.relay, value, isOffline(half.client))
  half.relay = relay
  if (command !== undefined) half.client?.send(command.text, command.room)
  half.store.set(RELAY_KEYS.sent, sent)
}

/**
 * Another tab wrote the battle. A tab still in the battle takes it over when that tab closed or
 * left (`mayWrite`), with no press and no message of its own client. A tab that is closed, left the
 * battle or found no client writes nothing here: two such tabs would write over each other without
 * end. Of two tabs in the battle the one that outranks writes once, and `write` sets no equal value
 * twice.
 */
function onBattle(half: Half, value: unknown, remote: boolean): void {
  if (!remote || value === undefined || hasLetGo(half.relay.state)) return
  write(half)
}

/**
 * Hooks the client. A battle whose request the client holds already came before the hook, its
 * join unheard: the tab asks to join it again.
 */
function hook(half: Half, win: ShowdownWindow): boolean {
  const client = clientOf(win)
  if (client === undefined) return false
  half.client = client
  if (half.relay.user === 'unknown') half.relay = { ...half.relay, user: userOfClient(client) }
  const missed = battleOfClient(client)
  if (missed !== undefined) half.relay = missedJoin(half.relay, missed)
  wrapReceive(client, (text) => {
    half.relay = withTabRejoin(client, half.relay, text)
    change(half, relayed(half.relay, text))
  })
  rejoin(half)
  half.teller.tell()
  return true
}

/**
 * Looks for the client every 20 ms, the add-on's one timer, and gives up after 10 s: on a page of
 * the client it then says that it found none.
 */
function look(half: Half, win: ShowdownWindow): void {
  if (hook(half, win)) return
  const start = half.clock.now()
  const stop = half.clock.every(LOOK_EVERY, () => {
    if (hook(half, win)) {
      stop()
    } else if (half.clock.now() - start >= LOOK_FOR) {
      stop()
      if (win.document.querySelector(CLIENT_PAGE) === null) return
      change(half, { ...half.relay, state: 'unknown-client' })
    }
  })
}

/** A tab's own ID: two tabs that join at the same time still differ by it. */
const drawTab = (): string => Math.random().toString(36).slice(2)

/**
 * Starts the Showdown half. After a reload its press count goes on from the stored answer, so a
 * choice it sent before is never sent again. `tab` names the tab in its claim on the battle.
 * Returns what the half tells of that battle.
 */
export function startShowdownHalf(
  win: ShowdownWindow,
  store: Store,
  clock: Clock,
  tab = drawTab(),
): Followed {
  const relay = { ...NO_RELAY, press: pressOf(store.get(RELAY_KEYS.sent)) }
  const half: Half = {
    store,
    clock,
    relay,
    tab,
    joined: 0,
    locks: win.navigator?.locks,
    locked: false,
    awaited: new Set(),
    teller: teller(() => followedOf(half.relay)),
  }
  store.listen(RELAY_KEYS.wanted, (value) => {
    onWanted(half, value)
  })
  store.listen(RELAY_KEYS.choice, (value) => {
    onChoice(half, value)
  })
  store.listen(RELAY_KEYS.battle, (value, remote) => {
    onBattle(half, value, remote)
  })
  win.addEventListener('pagehide', () => {
    change(half, closing(half.relay))
  })
  win.addEventListener('pageshow', () => {
    change(half, reopened(half.relay))
  })
  keepLock(half.locks, tab, win, (held) => {
    half.locked = held
    if (held) write(half)
  })
  look(half, win)
  return half.teller.followed
}
