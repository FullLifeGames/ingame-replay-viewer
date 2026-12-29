// The add-on's half in the player's Showdown tab. It hooks the client's own `receive`, keeps the
// messages of the battle it follows (`src/live/follow.ts`), writes them for our page once the
// player pressed "Join my battle" (`half.ts`), and hands each choice of our page to the client's own
// `send`, as it does the leave and the join that bring the player's own battle after a guest's join.
// Through a wrapper on that `send` it notices that the player picked among Showdown's own buttons,
// and nothing else of what goes out (`client.ts`, `src/live/own-pick.ts`). Past its
// start it runs on no timer: that another tab is gone it learns from the store or from that tab's
// lock (`tab-lock.ts`).
//
// A tab runs this half twice (`start.ts`): on the manager's store for the live page in a second tab,
// and on the tab's own store for the page in the battle room. Each has its own relay, ID, lock and
// wrapper on `receive`; what one of them may do alone in the tab is in `tab-rejoin.ts`. What a half
// tells of the battle it follows (`followed`) stays inside the tab and writes into no store, so
// ADR 0011 holds in both: nothing of a battle enters a store before that store holds `irv-wanted`.

import { hasLetGo, mayAnswerLeft, mayRejoin } from '../../live/claim'
import { followedOf, missedJoin, rejoinOf, relayed } from '../../live/follow'
import { gamePicked, ownPicked } from '../../live/own-pick'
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
  wrapSend,
} from './client'
import type { ShowdownWindow } from './client'
import type { Store } from './gm'
import { teller } from './followed'
import type { Followed } from './followed'
import { heldClaim, wantedAt, write } from './half'
import type { Half } from './half'
import { keepLock } from './tab-lock'
import { noteRejoin, sendByAddon, sentByAddon, withTabRejoin } from './tab-rejoin'

export interface Clock {
  now(): number
  /** Calls `tick` every `ms` until the returned function stops it. */
  every(ms: number, tick: () => void): () => void
}

/** The client's object appears after the add-on starts: it looks this often, and this long. */
const LOOK_EVERY = 20
const LOOK_FOR = 10_000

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
  for (const command of commands) sendByAddon(client, command)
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
  if (command !== undefined && half.client !== undefined) sendByAddon(half.client, command)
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
  // A pick of the add-on's, from either half, replaces the player's own: the last pick wins.
  wrapSend(
    client,
    () => followedOf(half.relay)?.room,
    (word) => {
      const [ours, offline] = [sentByAddon(client), isOffline(client)]
      change(
        half,
        ours === undefined
          ? ownPicked(half.relay, word, offline)
          : gamePicked(half.relay, ours, offline),
      )
    },
  )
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
