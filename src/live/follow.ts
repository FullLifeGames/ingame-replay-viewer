// Which battle a Showdown tab follows (#178): the relay after each text the Showdown client
// receives. The add-on runs on every page of Showdown's client and hears every room, so a tab
// follows the battle in which the server asks the player for a choice: the server sends a request
// to the player alone, never to a watcher. It holds that battle until it ends or goes; a battle
// room's join meanwhile starts a candidate that writes nothing until its request comes. Pure: the
// add-on bundles this module, so it reads messages without the dex.

import { messageOf } from './message'
import type { Message } from './message'
import { BATTLE_ROOM, isRecord, NO_RELAY } from './relay'
import type { Relay } from './relay'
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

/** What a message that begins with `|noinit|` or `|deinit` means: the battle is gone, or nothing. */
function noticeOf(body: string): 'gone' | 'nothing' | undefined {
  const [, kind, reason] = (body.split('\n', 1)[0] ?? '').split('|')
  if (kind === 'deinit') return 'gone'
  if (kind === 'noinit') return reason === 'nonexistent' ? 'gone' : 'nothing'
  return undefined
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

/** The relay after a battle message of its own room: a join starts the list anew, the rest goes on it. */
function messaged(relay: Relay, room: string, body: string): Relay {
  const message = messageOf(body)
  const ended = endsIn(message)
  const mine = relay.mine || asksPlayer(message)
  if (message.joins) {
    const requestId = requestIdAfter(undefined, message)
    const joins = relay.joins + 1
    return { ...relay, room, messages: [body], state: 'playing', requestId, joins, ended, mine }
  }
  if (relay.state === 'reload') return relay
  const requestId = requestIdAfter(relay.requestId, message)
  return {
    ...relay,
    messages: [...relay.messages, body],
    requestId,
    ended: relay.ended || ended,
    mine,
  }
}

/** Whether the tab keeps its battle whatever another room sends: the player's, still in play. */
const holds = ({ mine, ended, state }: Relay): boolean =>
  mine && !ended && (state === 'playing' || state === 'reload')

/**
 * The relay after a message of another battle room: its join starts a candidate in its place, and
 * a request to the player without the join asks for a reload. The tab keeps its count of presses
 * and joins; any other text of that room is ignored.
 */
function elsewhere(relay: Relay, room: string, body: string): Relay {
  const { press, joins } = relay
  const message = messageOf(body)
  if (message.joins) return messaged({ ...NO_RELAY, press, joins }, room, body)
  if (!asksPlayer(message)) return relay
  return { ...NO_RELAY, press, joins, room, state: 'reload', mine: true }
}

/** The relay after one text the Showdown client receives, with its room line. */
export function relayed(relay: Relay, text: string): Relay {
  const battle = battleOf(text)
  if (!battle) return relay
  const { room, body } = battle
  const notice = noticeOf(body)
  if (battle.room !== relay.room) {
    return holds(relay) || notice !== undefined ? relay : elsewhere(relay, room, body)
  }
  if (relay.state === 'gone' || notice === 'nothing') return relay
  if (notice === 'gone') return { ...relay, state: 'gone', requestId: undefined }
  return messaged(relay, room, body)
}
