// Which battle a Showdown tab follows (#178): the relay after each text the Showdown client
// receives. Pure: the add-on bundles this module, so it reads messages without the dex.

import { messageOf } from './message'
import type { Message } from './message'
import { BATTLE_ROOM, isRecord } from './relay'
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

/** The open request's ID after a message: only a message to the player opens or closes one. */
function requestIdAfter(before: number | undefined, { toPlayer, lines }: Message) {
  if (!toPlayer) return before
  let requestId = before
  for (const { key, text } of lines) {
    if (key === '|request|') requestId = requestIdOf(text.slice(key.length))
  }
  return requestId
}

/** The relay after a battle message of `room`: a join starts the list anew, the rest goes on it. */
function messaged(relay: Relay, room: string, body: string): Relay {
  const message = messageOf(body)
  const ended = endsIn(message)
  if (message.joins) {
    const requestId = requestIdAfter(undefined, message)
    const joins = relay.joins + 1
    return { ...relay, room, messages: [body], state: 'playing', requestId, joins, ended }
  }
  if (relay.room === undefined) return { ...relay, room, state: 'reload' }
  if (relay.state === 'reload') return relay
  const requestId = requestIdAfter(relay.requestId, message)
  return { ...relay, messages: [...relay.messages, body], requestId, ended: relay.ended || ended }
}

/** The relay after one text the Showdown client receives, with its room line. */
export function relayed(relay: Relay, text: string): Relay {
  const battle = battleOf(text)
  if (!battle || (relay.room !== undefined && battle.room !== relay.room)) return relay
  if (relay.state === 'gone') return relay
  const { room, body } = battle
  const notice = noticeOf(body)
  if (notice === 'nothing') return relay
  if (notice === 'gone') return { ...relay, room, state: 'gone', requestId: undefined }
  return messaged(relay, room, body)
}
