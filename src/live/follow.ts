// Which battle a Showdown tab follows (#178): the relay after each text the Showdown client
// receives. The add-on runs on every page of Showdown's client and hears every room, so a tab
// follows the battle in which the server asks the player for a choice: the server sends a request
// to the player alone, never to a watcher. It holds that battle until it ends or goes; a battle
// room's join meanwhile starts a candidate that writes nothing until its request comes. A join that
// came while the tab's user was a guest brought the watcher's battle, and a request whose join the
// tab never heard (the client joined before the add-on hooked it) brought none: at the player's
// request the tab asks to leave and join again, and writes nothing until the player's own join
// (W8-135) or until the battle ends before the add-on asked. Pure: the add-on bundles this module, so it reads messages without the dex.

import { messageOf } from './message'
import type { Message } from './message'
import { picksAfter } from './own-pick'
import { withoutPick } from './pick-reason'
import { BATTLE_ROOM, isRecord, NO_RELAY, sameBattle } from './relay'
import type { Command, Relay, TabUser } from './relay'
import type { LogLine } from '../script/lines'

/** The lines that end a battle. */
const END: ReadonlySet<LogLine['key']> = new Set(['|win|', '|tie|'])

const endsIn = ({ lines }: Message): boolean => lines.some(({ key }) => END.has(key))

/** The battle room a server text belongs to, and the message without its room line. */
function battleOf(text: string): { room: string; body: string } | undefined {
  const end = text.indexOf('\n')
  const room = text.slice(1, end)
  return text.startsWith('>') && end > 0 && BATTLE_ROOM.test(room)
    ? { room, body: text.slice(end + 1) }
    : undefined
}

/**
 * What a message that begins with `|deinit` or `|noinit|` says: the tab left the room (`left`), the
 * room does not exist (`gone`), or the server refused the tab's join (`refused`).
 */
function noticeOf(body: string): 'left' | 'gone' | 'refused' | undefined {
  const [, kind, reason] = (body.split('\n', 1)[0] ?? '').split('|')
  if (kind === 'deinit') return 'left'
  if (kind === 'noinit') return reason === 'nonexistent' ? 'gone' : 'refused'
  return undefined
}

/**
 * The other ID that a message gives the battle's `room`: the server renames it with a `|noinit|`
 * when the battle becomes private or public, both clients keep the room under the new ID, and all
 * that follows comes under it (#260).
 */
function newRoom(room: string, body: string): string | undefined {
  const [, kind, reason, to = ''] = (body.split('\n', 1)[0] ?? '').split('|')
  const renamed = kind === 'noinit' && reason === 'rename'
  return renamed && BATTLE_ROOM.test(to) && sameBattle(room, to) ? to : undefined
}

/** The `rqid` of a request's JSON; none for `null`, an empty request or one it cannot read. */
function requestIdOf(json: string): number | undefined {
  try {
    const request: unknown = JSON.parse(json)
    return isRecord(request) && typeof request.rqid === 'number' ? request.rqid : undefined
  } catch {
    return undefined
  }
}

/** Whether a message asks the player for a choice: only the player receives a request. */
const asksPlayer = ({ toPlayer, lines }: Message): boolean =>
  toPlayer && lines.some(({ key }) => key === '|request|')

/** The open request's ID after a message: only a message to the player opens or closes one. */
function requestIdAfter(before: number | undefined, { toPlayer, lines }: Message) {
  if (!toPlayer) return before
  let requestId = before
  for (const { key, text } of lines) {
    if (key === '|request|') requestId = requestIdOf(text.slice(key.length))
  }
  return requestId
}

/** The tab's user after a text outside the battle rooms: `|updateuser|`'s second field says
 * whether the user has a name (`1`) or is a guest (`0`). */
function userAfter(user: TabUser, text: string): TabUser {
  const lines = text.split('\n').filter((line) => line.startsWith('|updateuser|'))
  const named = lines.at(-1)?.split('|')[3]
  if (named === undefined) return user
  return named === '1' ? 'named' : 'guest'
}

/** The relay after a text outside the battle rooms: itself unless the tab's user changed. */
function withUser(relay: Relay, text: string): Relay {
  const user = userAfter(relay.user, text)
  return user === relay.user ? relay : { ...relay, user }
}

/** A watcher's battle that the server now asks the player for a choice in: the tab drops what it
 * holds and asks to join again. */
const dueAfter = (relay: Relay, message: Message): Relay =>
  relay.watched && relay.rejoin === undefined && asksPlayer(message)
    ? { ...relay, messages: [], requestId: undefined, rejoin: 'due', fromStart: undefined }
    : relay

/** The relay after a battle message of its own room: a join starts the list anew, the rest goes on it. */
function messaged(relay: Relay, room: string, text: string): Relay {
  const body = withoutPick(relay, text)
  const message = messageOf(body)
  const ended = endsIn(message)
  const mine = relay.mine || asksPlayer(message)
  if (message.joins) {
    const requestId = requestIdAfter(undefined, message)
    const joins = relay.joins + 1
    const watched = relay.user === 'guest'
    const state = 'playing' as const
    const fromStart = relay.fromStart === true || turnOf([body]) <= 1
    const joined = {
      ...relay,
      room,
      messages: [body],
      state,
      requestId,
      joins,
      ended,
      mine,
      watched,
      fromStart,
    }
    return dueAfter({ ...joined, ...picksAfter(joined, message.lines), rejoin: undefined }, message)
  }
  if (relay.state === 'reload') return relay
  const requestId = requestIdAfter(relay.requestId, message)
  const picks = picksAfter({ ...relay, requestId }, message.lines)
  const ran = relay.ended || ended
  return dueAfter(
    { ...relay, messages: [...relay.messages, body], requestId, ended: ran, mine, ...picks },
    message,
  )
}

/** Whether the tab keeps its battle whatever another room sends: the player's, still in play. */
const holds = ({ mine, ended, state }: Relay): boolean =>
  mine && !ended && (state === 'playing' || state === 'reload')

/** A tab that follows no battle, with its count of presses and joins and what it knows of its user. */
const followsNone = ({ press, joins, user }: Relay): Relay => ({ ...NO_RELAY, press, joins, user })

/**
 * The relay of the player's battle in `room` whose join the tab never heard: it asks to join that
 * battle again. The tab keeps its count of presses and joins and what it knows of its user.
 */
export function missedJoin(relay: Relay, room: string): Relay {
  return { ...followsNone(relay), room, state: 'reload', mine: true, rejoin: 'due' }
}

/**
 * The relay after a message of another battle room: its join starts a candidate in its place, and
 * a request to the player without the join asks to join that battle again (`missedJoin`); any
 * other text of that room is ignored.
 */
function elsewhere(relay: Relay, room: string, body: string): Relay {
  const message = messageOf(body)
  if (message.joins) return messaged(followsNone(relay), room, body)
  return asksPlayer(message) ? missedJoin(relay, room) : relay
}

/** The player's battle that a tab follows, as the add-on tells it inside the tab. */
export interface Followed {
  readonly room: string
  /** The log's last turn; 0 before the first. A tab that waits for its join holds no log: 0 too. */
  readonly turn: number
  /** The battle has its win or tie. */
  readonly ended: boolean
  /** The tab came past turn 1, or it does not know the turn: it reloaded, joined as a guest or
   * missed its join. A join after a lost connection makes no tab late. */
  readonly late: boolean
}

const TURNS = /^\|turn\|(\d+)/gm

/** The last turn that `messages` name, or 0. */
function turnOf(messages: readonly string[]): number {
  for (let at = messages.length - 1; at >= 0; at -= 1) {
    const last = [...(messages[at] ?? '').matchAll(TURNS)].at(-1)
    if (last !== undefined) return Number(last[1])
  }
  return 0
}

/** The battle the tab follows: none for one the player only watches, or one gone for the tab. */
export function followedOf(relay: Relay): Followed | undefined {
  const { room, messages, state, ended, mine, fromStart } = relay
  if (room === undefined || !mine || state === 'gone') return undefined
  return { room, turn: turnOf(messages), ended, late: fromStart !== true }
}

/** The relay of a battle that is gone for the tab: it writes that state and asks no join. */
const letGo = (relay: Relay): Relay => ({
  ...relay,
  state: 'gone',
  requestId: undefined,
  rejoin: undefined,
  fromStart: undefined,
})

/** The relay after a message of its own room once the tab asked to join it again: the join counts,
 * and a `|noinit|` says the join failed and lets the battle go. The leave's `|deinit|` and
 * `|request|null` do not count. */
function rejoining(relay: Relay, room: string, body: string): Relay {
  const notice = noticeOf(body)
  if (notice === 'left') return relay
  if (notice !== undefined) return letGo(relay)
  return messageOf(body).joins ? messaged(relay, room, body) : relay
}

/** The relay after a message of its own room. Before the tab asked to join it again, a `|deinit|`
 * lets the battle go, and so does the battle's end: the server sends no request for an ended
 * battle, so a join then would bring nothing to play. A join of a battle that went counts all the
 * same, since only the server sends one: the player opened the room again. */
function ownRoom(relay: Relay, room: string, body: string): Relay {
  if (relay.rejoin === 'sent') return rejoining(relay, room, body)
  const notice = noticeOf(body)
  if (notice === 'refused') return relay
  if (relay.state === 'gone' && !messageOf(body).joins) return relay
  if (notice !== undefined) return letGo(relay)
  if (relay.rejoin === 'due' && endsIn(messageOf(body))) return followsNone(relay)
  return messaged(relay, room, body)
}

/** The relay in the battle's room `to`. A join that is on its way goes to the ID that is gone, so
 * the tab asks again. */
const movedTo = (relay: Relay, to: string): Relay => ({
  ...relay,
  room: to,
  rejoin: relay.rejoin && 'due',
})

/** Whether a text of `room` is one of the tab's own battle: the room it holds, or a join of the
 * same battle under its other ID, whose change came while the connection was down. */
const isOwn = (relay: Relay, room: string, body: string): boolean =>
  room === relay.room || (sameBattle(room, relay.room) && messageOf(body).joins)

/** The relay after one text the Showdown client receives, with its room line. */
export function relayed(relay: Relay, text: string): Relay {
  const battle = battleOf(text)
  if (!battle) return withUser(relay, text)
  const { room, body } = battle
  const to = room === relay.room ? newRoom(room, body) : undefined
  if (to !== undefined) return movedTo(relay, to)
  if (isOwn(relay, room, body)) return ownRoom(relay, room, body)
  return holds(relay) || noticeOf(body) !== undefined ? relay : elsewhere(relay, room, body)
}

/** The commands that make the client leave its battle and join it again, once, and the relay after
 * them; none unless a watcher's battle or a missed join asked for it. */
export function rejoinOf(relay: Relay): { relay: Relay; commands: Command[] } {
  const { room } = relay
  if (relay.rejoin !== 'due' || room === undefined) return { relay, commands: [] }
  const commands = [
    { room: '', text: `/leave ${room}` },
    { room: '', text: `/join ${room}` },
  ]
  return { relay: { ...relay, rejoin: 'sent' }, commands }
}
