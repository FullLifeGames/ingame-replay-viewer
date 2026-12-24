// What the add-on reads of Showdown's own client in the player's tab, and the wrappers it puts on the
// client's `receive` and `send`: the old client's object `app`, the new one's `PS`. The change check
// (`scripts/live-client-check.ts`) watches each name this module relies on.

import type { OwnWord } from '../../live/own-pick'
import { BATTLE_ROOM, isRecord } from '../../live/relay'
import type { TabUser } from '../../live/relay'
import type { TabLocks } from './tab-lock'

/** What both of Showdown's clients offer: `app` in the old one, `PS` in the new one. */
export interface Client {
  receive: (this: unknown, ...args: unknown[]) => unknown
  send: (text: string, room: string) => unknown
}

export interface ShowdownWindow {
  readonly app?: unknown
  readonly PS?: unknown
  /** The browser's locks, which a page over plain http has not. */
  readonly navigator?: { readonly locks?: TabLocks }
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

/** A move or a switch sent with `/choose`, a double's two parts among them; a lead is `team`. */
const PICK = /^\/choose (?:pass, )*(?:move|switch) /
/** Cancel: the old client sends `/undo` alone, the new one with the request's ID. */
const UNDO = /^\/undo(?: |$)/

/** The word for a command of the followed battle's room, or none for anything else. */
function wordFor(text: unknown): OwnWord | undefined {
  if (typeof text !== 'string') return undefined
  if (PICK.test(text)) return 'picked'
  return UNDO.test(text) ? 'undone' : undefined
}

/**
 * Puts a wrapper on the client's `send`, to notice that the player picked among Showdown's own
 * buttons (#247). The client's function runs first, with the same `this` and arguments, and its
 * result comes back untouched. All the player types goes through it, chat, private messages and the
 * login among them, so whatever is not for the room of the followed battle (`followed`) is dropped
 * at the first test. From that room's text one word of two leaves the wrapper, `picked` or
 * `undone`, and no part of the text. An error of ours stays in the wrapper.
 */
export function wrapSend(
  client: Client,
  followed: () => string | undefined,
  onWord: (word: OwnWord) => void,
): void {
  const found = client.send as (this: unknown, ...args: unknown[]) => unknown
  client.send = function (this: unknown, ...args: unknown[]): unknown {
    const result = found.apply(this, args)
    try {
      const [text, room] = args
      if (typeof room !== 'string' || room !== followed()) return result
      const word = wordFor(text)
      if (word !== undefined) onWord(word)
    } catch {
      // The command is on its way; an error of ours must never reach the client.
    }
    return result
  }
}

/**
 * What the client says of its user when the add-on finds it: the old client's `app.user` (a
 * Backbone model, `get('named')`), the new one's `PS.user.named`. The server's `|updateuser|` may
 * have come before the add-on hooked `receive`; any other object says nothing.
 */
export function userOfClient(client: unknown): TabUser {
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
export function battleOfClient(client: unknown): string | undefined {
  const rooms = isRecord(client) ? client.rooms : undefined
  if (!isRecord(rooms)) return undefined
  return Object.keys(rooms).find((id) => {
    const room = rooms[id]
    return BATTLE_ROOM.test(id) && isRecord(room) && isRecord(room.request)
  })
}

/**
 * Whether the client still has the room `room`: both take a closed room out of `rooms`. A client
 * that keeps no such list counts as having it.
 */
export function hasRoom(client: unknown, room: string): boolean {
  const rooms = isRecord(client) ? client.rooms : undefined
  return !isRecord(rooms) || isRecord(rooms[room])
}

/** The `readyState` of an open socket. */
const SOCKET_OPEN = 1

/**
 * Whether the client says that it has no connection: the old one by `isDisconnected` or its socket's
 * `readyState`, the new one by `isOffline` or its connection's `connected`, which is false while it
 * connects again. Both would keep a command for later. A client without these fields counts as online.
 */
export function isOffline(client: unknown): boolean {
  if (!isRecord(client)) return false
  const { isDisconnected, socket, isOffline: offline, connection } = client
  if (isDisconnected === true || offline === true) return true
  if (isRecord(connection) && connection.connected === false) return true
  return isRecord(socket) && typeof socket.readyState === 'number'
    ? socket.readyState !== SOCKET_OPEN
    : false
}
