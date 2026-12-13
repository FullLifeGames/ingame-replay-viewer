// The add-on's half in the player's Showdown tab. It hooks the client's own `receive`, keeps the
// messages of the battle it follows (`src/live/follow.ts`), writes them for our page once the
// player pressed "Join my battle", and hands each choice of our page to the client's own `send`,
// as it does the leave and the join that bring the player's own battle after a guest's join.
// Past its start it runs on no timer.

import { mayRejoin, mayWrite } from '../../live/claim'
import type { Claim } from '../../live/claim'
import { missedJoin, rejoinOf, relayed } from '../../live/follow'
import {
  BATTLE_ROOM,
  battleValue,
  closing,
  commandFor,
  isRecord,
  isWanted,
  NO_RELAY,
  pressOf,
  RELAY_KEYS,
  reopened,
} from '../../live/relay'
import type { Relay, TabUser } from '../../live/relay'
import type { Store } from './gm'

export interface Clock {
  now(): number
  /** Calls `tick` every `ms` until the returned function stops it. */
  every(ms: number, tick: () => void): () => void
}

/** What both of Showdown's clients offer: `app` in the old one, `PS` in the new one. */
export interface Client {
  receive: (this: unknown, ...args: unknown[]) => unknown
  send: (text: string, room: string) => unknown
}

export interface ShowdownWindow {
  readonly app?: unknown
  readonly PS?: unknown
  readonly document: { querySelector(selectors: string): unknown }
  addEventListener(
    type: 'pagehide' | 'pageshow',
    listener: (event: { readonly persisted: boolean }) => void,
  ): void
}

/**
 * The scripts that load Showdown's client on its own pages: the old client's in `index-old.html`,
 * the new one's in `index-new.html`. The change check watches both.
 */
export const CLIENT_SCRIPTS = ['/js/oldclient/client.js', '/js/client-main.js'] as const

/**
 * A page that loads one of them is Showdown's client. The site's other web pages, such as a
 * directory listing or the 404 page, load none, so they never say that the client changed.
 */
export const CLIENT_PAGE = CLIENT_SCRIPTS.map((path) => `script[src*="${path}"]`).join(', ')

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
}

const isClient = (value: unknown): value is Client =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Partial<Client>).receive === 'function' &&
  typeof (value as Partial<Client>).send === 'function'

/** The old client's object or the new one's, once it has `receive` and `send`. */
export const clientOf = (win: ShowdownWindow): Client | undefined =>
  [win.app, win.PS].find(isClient)

/**
 * Puts a wrapper on the client's `receive`. It calls the function it found first, with the same
 * `this` and arguments, and returns its result; then it hands the text to `onText`. An error of
 * ours stays in the wrapper: the client gets every text whatever the add-on does with it.
 */
export function wrapReceive(client: Client, onText: (text: string) => void): void {
  const found = client.receive
  client.receive = function (this: unknown, ...args: unknown[]): unknown {
    const result = found.apply(this, args)
    try {
      const [text] = args
      if (typeof text === 'string') onText(text)
    } catch {
      // The client has its text already; an error of ours must never reach it.
    }
    return result
  }
}

/** The time of the press of "Join my battle" that still counts, or none. */
function wantedAt({ store, clock }: Half): number | undefined {
  const value = store.get(RELAY_KEYS.wanted)
  return isWanted(value, clock.now()) ? value.at : undefined
}

/** The tab's claim under the press that counts, while it holds the battle; else none. */
function heldClaim(half: Half): Claim | undefined {
  const press = wantedAt(half)
  if (press === undefined) return undefined
  const claim = { tab: half.tab, joined: half.joined, press }
  return mayWrite(half.store.get(RELAY_KEYS.battle), half.relay, claim) ? claim : undefined
}

/**
 * Writes the battle under the tab's claim. An equal value stays as it is, so a script manager that
 * reports a tab's own write back as another tab's starts no loop (`onBattle`).
 */
function write(half: Half): void {
  const battle = battleValue(half.relay)
  const claim = battle === undefined ? undefined : heldClaim(half)
  if (claim === undefined) return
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
  const press = wantedAt(half)
  if (press === undefined) return
  if (!mayRejoin(half.store.get(RELAY_KEYS.battle), half.relay, press)) return
  const { relay, commands } = rejoinOf(half.relay)
  half.relay = relay
  for (const command of commands) half.client?.send(command.text, command.room)
}

function change(half: Half, relay: Relay): void {
  if (relay === half.relay) return
  if (relay.joins !== half.relay.joins) half.joined = half.clock.now()
  half.relay = relay
  write(half)
  rejoin(half)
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
 * A press in the game's menu: one command at most, and the answer for our page. A tab that follows
 * no battle of the player's answers nothing, so it never writes over the answer of the tab that does.
 */
function onChoice(half: Half, value: unknown): void {
  if (value === undefined || battleValue(half.relay) === undefined) return
  if (heldClaim(half) === undefined) return
  const { relay, command, sent } = commandFor(half.relay, value)
  half.relay = relay
  if (command !== undefined) half.client?.send(command.text, command.room)
  half.store.set(RELAY_KEYS.sent, sent)
}

/**
 * Another tab wrote the battle. A tab still in the battle takes it over when that tab closed or
 * left (`mayWrite`), with no press and no message of its own client. `write` sets no equal value
 * twice, so this cannot loop; of two live tabs the one that outranks writes once.
 */
function onBattle(half: Half, value: unknown, remote: boolean): void {
  if (!remote || value === undefined || half.relay.state === 'closed') return
  write(half)
}

/**
 * What the client says of its user when the add-on finds it: the old client's `app.user` (a
 * Backbone model, `get('named')`), the new one's `PS.user.named`. The server's `|updateuser|` may
 * have come before the add-on hooked `receive`; any other object says nothing.
 */
function userOfClient(client: unknown): TabUser {
  const user = isRecord(client) ? client.user : undefined
  if (!isRecord(user)) return 'unknown'
  const { get } = user
  const named: unknown =
    typeof get === 'function' ? (get as (key: string) => unknown).call(user, 'named') : user.named
  if (typeof named !== 'boolean') return 'unknown'
  return named ? 'named' : 'guest'
}

/**
 * The battle room in which the client holds an open request when the add-on finds it: both clients
 * keep their rooms by ID in `rooms` (`app.rooms`, `PS.rooms`) and a battle room's open request in
 * its `request`. The new client may join a battle and get its request before the add-on starts.
 */
function battleOfClient(client: unknown): string | undefined {
  const rooms = isRecord(client) ? client.rooms : undefined
  if (!isRecord(rooms)) return undefined
  return Object.keys(rooms).find((id) => {
    const room = rooms[id]
    return BATTLE_ROOM.test(id) && isRecord(room) && isRecord(room.request)
  })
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
    change(half, relayed(half.relay, text))
  })
  rejoin(half)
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
 */
export function startShowdownHalf(
  win: ShowdownWindow,
  store: Store,
  clock: Clock,
  tab = drawTab(),
): void {
  const relay = { ...NO_RELAY, press: pressOf(store.get(RELAY_KEYS.sent)) }
  const half: Half = { store, clock, relay, tab, joined: 0 }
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
  look(half, win)
}
