// The rules of the relay between the player's Showdown tab and our page. The add-on keeps four
// values in the script manager's storage; both of its halves follow these rules, and our page reads
// the battle from them. Pure: the add-on bundles this module, so it reads messages without the dex.

import type { Claim } from './claim'
import { messageOf } from './message'
import type { Message } from './message'
import type { LogLine } from '../script/lines'

/** The version of every value the relay keeps; a value of another version is refused. */
export const RELAY_VERSION = 1

/** The four values in the script manager's storage. */
export const RELAY_KEYS = {
  /** Our page, at "Join my battle": before it, nothing leaves the Showdown tab. */
  wanted: 'irv-wanted',
  /** The Showdown tab: its battle's messages from the last join on. */
  battle: 'irv-battle',
  /** Our page, at a press in the game's menu. */
  choice: 'irv-choice',
  /** The Showdown tab: the press it sent or refused. */
  sent: 'irv-sent',
} as const

/**
 * `reload`: the first battle message was no join, so the tab must load the battle anew. `gone`: the
 * server has no such battle or the tab left it. `closed`: the tab was closed. `unknown-client`: the
 * add-on found no Showdown client to hook.
 */
export type RelayState = 'playing' | 'reload' | 'gone' | 'closed' | 'unknown-client'

/** Why the Showdown tab sent no command for a choice. */
type Refusal = 'version' | 'shape' | 'room' | 'repeat' | 'kind' | 'late' | 'no-battle'

interface WantedValue {
  readonly version: typeof RELAY_VERSION
  readonly at: number
}

export interface BattleValue {
  readonly version: typeof RELAY_VERSION
  readonly room?: string
  /** The server's messages without their room line, one each, from the last join on. */
  readonly messages: readonly string[]
  readonly state: RelayState
  /** The tab that wrote the value, as `src/live/claim.ts` judges it. */
  readonly claim?: Claim
}

export interface ChoiceValue {
  readonly version: typeof RELAY_VERSION
  readonly room: string
  /** Counts the player's presses: each press sends one choice at most. */
  readonly press: number
  /** A move or a switch with the request's ID, as `answerTo` gives it. */
  readonly choice: string
}

export interface SentValue {
  readonly version: typeof RELAY_VERSION
  readonly press: number
  readonly refused?: Refusal
}

/** What a Showdown tab holds of its battle. */
export interface Relay {
  readonly room?: string | undefined
  readonly messages: readonly string[]
  readonly state: RelayState
  /** The ID of the open request. */
  readonly requestId?: number | undefined
  /** The last press the tab took. */
  readonly press: number
  /** Counts the joins the tab received. */
  readonly joins: number
  /** The battle has its win or tie. */
  readonly ended: boolean
}

/** A command for Showdown's client, with the room it goes to. */
interface Command {
  readonly room: string
  readonly text: string
}

/** A choice judged: the relay after it, the command if it goes out, and the answer for our page. */
export interface Judged {
  readonly relay: Relay
  readonly command?: Command | undefined
  readonly sent: SentValue
}

/** A Showdown tab before its first battle message. */
export const NO_RELAY: Relay = { messages: [], state: 'playing', press: 0, joins: 0, ended: false }

/** How long a press of "Join my battle" lets the battle out. */
const WANTED_FOR = 2 * 60 * 60 * 1000

/** A battle room's ID: `battle-<format>-<number>`, with a password part for a hidden battle. */
export const BATTLE_ROOM = /^battle-[a-z0-9]+-\d+(?:-[a-z0-9]+)?$/

/** The only choices that leave: a move or a switch, with the request's ID. */
const MOVE_OR_SWITCH = /^(?:move [1-4]|switch [1-6])\|(\d+)$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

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

/** The value for `irv-battle`, or none while the tab follows no battle. */
export function battleValue({ room, messages, state }: Relay): BattleValue | undefined {
  if (room === undefined && state !== 'unknown-client') return undefined
  return { version: RELAY_VERSION, ...(room === undefined ? {} : { room }), messages, state }
}

/** The relay when its tab closes; a battle that is gone stays gone. */
export const closing = (relay: Relay): Relay =>
  relay.state === 'gone' ? relay : { ...relay, state: 'closed' }

/** The relay when its tab comes back from the browser's cache after it was closed. */
export const reopened = (relay: Relay): Relay =>
  relay.state === 'closed' ? { ...relay, state: 'playing' } : relay

/** Whether `irv-wanted` holds a press of "Join my battle" that still counts at `now`. */
export function isWanted(value: unknown, now: number): value is WantedValue {
  if (!isRecord(value) || value.version !== RELAY_VERSION || typeof value.at !== 'number') {
    return false
  }
  return value.at <= now && now - value.at < WANTED_FOR
}

const STATES: ReadonlySet<unknown> = new Set<RelayState>([
  'playing',
  'reload',
  'gone',
  'closed',
  'unknown-client',
])

const isMessages = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((message) => typeof message === 'string')

const fitsBattle = ({ room, messages, state }: Record<string, unknown>): boolean =>
  (room === undefined || typeof room === 'string') && isMessages(messages) && STATES.has(state)

/** The stored value of `irv-battle` when it is a battle of this version, else none. */
export function storedBattle(value: unknown): BattleValue | undefined {
  if (!isRecord(value) || value.version !== RELAY_VERSION) return undefined
  return fitsBattle(value) ? (value as unknown as BattleValue) : undefined
}

/** The press a stored choice or answer names, or 0 for a value with none. */
export const pressOf = (value: unknown): number =>
  isRecord(value) && typeof value.press === 'number' ? value.press : 0

const isChoiceValue = (
  value: Record<string, unknown>,
): value is Record<string, unknown> & ChoiceValue =>
  typeof value.room === 'string' &&
  Number.isSafeInteger(value.press) &&
  (value.press as number) > 0 &&
  typeof value.choice === 'string'

/** Whether `value` is a choice of this version, or why not. */
function shapeOf(value: unknown): Refusal | ChoiceValue {
  if (!isRecord(value)) return 'shape'
  if (value.version !== RELAY_VERSION) return 'version'
  return isChoiceValue(value) ? value : 'shape'
}

/** Why the relay sends no command for `value`, or none when it sends one. */
function refusalOf(relay: Relay, choice: unknown): Refusal | undefined {
  const value = shapeOf(choice)
  if (typeof value === 'string') return value
  if (relay.room === undefined || relay.state !== 'playing') return 'no-battle'
  if (value.room !== relay.room) return 'room'
  if (value.press <= relay.press) return 'repeat'
  const requestId = MOVE_OR_SWITCH.exec(value.choice)?.[1]
  if (requestId === undefined) return 'kind'
  return Number(requestId) === relay.requestId ? undefined : 'late'
}

/**
 * The command for a value of `irv-choice`: `/choose` with a move or a switch for the open request
 * of the followed room, once per press. A press the relay judged by its choice counts as taken.
 */
export function commandFor(relay: Relay, value: unknown): Judged {
  const press = pressOf(value)
  const refused = refusalOf(relay, value)
  const sent: SentValue = { version: RELAY_VERSION, press }
  if (refused === undefined) {
    const { room, choice } = value as ChoiceValue
    return { relay: { ...relay, press }, command: { room, text: `/choose ${choice}` }, sent }
  }
  const taken = refused === 'kind' || refused === 'late'
  return { relay: taken ? { ...relay, press } : relay, sent: { ...sent, refused } }
}

/**
 * A log without its player lines. The server sends a player's line twice to the tab that joins, in
 * the join and after it, and the next join's log holds it once; the lines name the players alone.
 */
const isPlayerLine = (line: string): boolean => line.startsWith('|player|')

const withoutPlayers = (log: string): string =>
  log
    .split('\n')
    .filter((line) => !isPlayerLine(line))
    .join('\n')

/** Whether the log after a reload goes on from the log already played, its player lines aside. */
export const goesOn = (played: string, now: string): boolean =>
  withoutPlayers(now).startsWith(withoutPlayers(played))

/**
 * The lines a reloaded log `now` adds to the log already played, their player lines aside as
 * `goesOn` compares them; nothing for a log that does not go on.
 */
export function tailAfter(played: string, now: string): string {
  return goesOn(played, now) ? withoutPlayers(now).slice(withoutPlayers(played).length) : ''
}
