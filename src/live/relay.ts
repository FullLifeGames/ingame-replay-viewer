// The rules of the relay between the player's Showdown tab and our page. The add-on keeps four
// values in the script manager's storage; both of its halves follow these rules, and our page reads
// the battle from them; `src/live/follow.ts` says which battle a tab follows. Pure: the add-on
// bundles this module.

import type { Claim } from './claim'
import {
  type GamePick,
  heldRequest,
  type OwnPick,
  ownRequest,
  type TakenBack,
  undoneRequest,
} from './own-pick.ts'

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
 * `reload`: the server asked the player for a choice in a battle whose join the tab never received,
 * so the tab must load the battle anew: it joins it again (`rejoin`) and holds that battle until a
 * join, its end or the room goes (`src/live/follow.ts`). The page still reads the state, as an
 * earlier add-on wrote it. `gone`: the server has no such battle or the tab left it. `closed`:
 * the tab was closed. `unknown-client`: the add-on found no Showdown client to hook.
 */
export type RelayState = 'playing' | 'reload' | 'gone' | 'closed' | 'unknown-client'

/** Why the Showdown tab sent no command for a choice. */
type Refusal = 'version' | 'shape' | 'room' | 'repeat' | 'kind' | 'late' | 'no-battle' | 'offline'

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
  /** The open request that a pick among Showdown's own buttons answers (`own-pick.ts`). */
  readonly own?: number
  /** The open request whose pick the server held at the tab's join, wherever it was made, or that
   * the add-on sent for the game. */
  readonly held?: number
  /** The open request whose pick the player took back with Showdown's Cancel. */
  readonly undone?: number
}

export interface ChoiceValue {
  readonly version: typeof RELAY_VERSION
  readonly room: string
  /** Counts the player's presses: each press sends one choice at most. */
  readonly press: number
  /** The choice with the request's ID, as `answerTo` gives it: a move, with or without Tera, Mega
   * Evolution, Ultra Burst, a Z-Move or Dynamax, a switch, or a double's two choices. */
  readonly choice: string
}

export interface SentValue {
  readonly version: typeof RELAY_VERSION
  readonly press: number
  readonly refused?: Refusal
}

/** What the server last said of the tab's user: a guest, a name, or nothing yet. */
export type TabUser = 'unknown' | 'guest' | 'named'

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
  /** The server asked the player for a choice in this room: the player plays the battle. */
  readonly mine: boolean
  readonly user: TabUser
  /** The battle's last join came while the tab's user was a guest: a watcher's battle. */
  readonly watched: boolean
  /**
   * The tab must leave its battle and join it again to get the player's own, after a watcher's join
   * or none it heard (`src/live/follow.ts`): `due` until the add-on sent the two commands, `sent`
   * after; it writes nothing meanwhile. The battle's end lets a `due` battle go.
   */
  readonly rejoin?: 'due' | 'sent' | undefined
  /** The player's pick among Showdown's own buttons; `ownRequest` says whether it still counts. */
  readonly own?: OwnPick | undefined
  /** The pick that the server held at the tab's join, the player's own or the game's. */
  readonly held?: OwnPick | undefined
  /** The game's pick that the add-on sent; a pick or a Cancel of the player's comes after it. */
  readonly game?: GamePick | undefined
  /** The player's last Cancel on Showdown; `undoneRequest` says whether it still counts. */
  readonly undone?: TakenBack | undefined
  /** The tab heard the battle from its start: a join of it brought turn 1 at most. */
  readonly fromStart?: boolean | undefined
}

/** A command for Showdown's client, with the room it goes to; `''` is the global room. */
export interface Command {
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
export const NO_RELAY: Relay = {
  messages: [],
  state: 'playing',
  press: 0,
  joins: 0,
  ended: false,
  mine: false,
  user: 'unknown',
  watched: false,
}

/** How long a press of "Join my battle" waits for a battle; the one it took plays on past it
 * (`src/live/claim.ts`). */
export const WANTED_FOR = 2 * 60 * 60 * 1000

/** A battle room's ID: `battle-<format>-<number>`, with a password part for a hidden battle. */
export const BATTLE_ROOM = /^battle-[a-z0-9]+-\d+(?:-[a-z0-9]+)?$/

/**
 * Whether `a` and `b` are rooms of one battle. The server gives a battle's room another ID when it
 * becomes private or public: the password part comes or goes, the format and the number stay.
 */
export const sameBattle = (a: string | undefined, b: string | undefined): boolean =>
  a === b || (a !== undefined && b !== undefined && withoutPassword(a) === withoutPassword(b))
const withoutPassword = (room: string): string => room.split('-', 3).join('-')

/** The format's ID in a battle room's ID. */
export const formatOfRoom = (room: string): string => room.split('-')[1] ?? ''

/** The word that may follow a move and its target: Showdown takes one a part. */
const GIMMICK = 'terastallize|mega|ultra|zmove|max'

/** One part of a choice: a move (with a target and a gimmick), a switch, or a pass. */
const SLOT = `move [1-4](?: -?[12])?(?: (?:${GIMMICK}))?|switch [1-6]`
const PART = `${SLOT}|pass`

/**
 * The only choices that leave, with the request's ID: a single's move or switch, and a double's
 * two parts joined by a comma (a pass is a part there but never the whole of a choice).
 */
const MOVE_OR_SWITCH = new RegExp(`^(?:${SLOT}|(?:${PART}), (?:${PART}))\\|(\\d+)$`)

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** The value for `irv-battle`, or none while the tab follows no battle of the player's. */
export function battleValue(relay: Relay): BattleValue | undefined {
  const { room, messages, state, mine, rejoin } = relay
  if (rejoin !== undefined) return undefined
  if (room === undefined ? state !== 'unknown-client' : !mine) return undefined
  const own = ownRequest(relay)
  const held = heldRequest(relay)
  const undone = undoneRequest(relay)
  return {
    version: RELAY_VERSION,
    ...(room !== undefined && { room }),
    messages,
    state,
    ...(own !== undefined && { own }),
    ...(held !== undefined && { held }),
    ...(undone !== undefined && { undone }),
  }
}

/** The relay when its tab closes; a battle that is gone stays gone. */
export const closing = (relay: Relay): Relay =>
  relay.state === 'gone' ? relay : { ...relay, state: 'closed' }

/** The relay when its tab comes back from the browser's cache after it was closed. */
export const reopened = (relay: Relay): Relay =>
  relay.state === 'closed' ? { ...relay, state: 'playing' } : relay

/** Whether `irv-wanted` holds a press of "Join my battle", made at `now` or before. */
export const isPress = (value: unknown, now: number): value is WantedValue =>
  isRecord(value) &&
  value.version === RELAY_VERSION &&
  typeof value.at === 'number' &&
  value.at <= now

/** Whether `irv-wanted` holds a press that still waits for a battle at `now`. */
export const isWanted = (value: unknown, now: number): value is WantedValue =>
  isPress(value, now) && now - value.at < WANTED_FOR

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
  if (relay.room === undefined || relay.state !== 'playing' || !relay.mine) return 'no-battle'
  if (!sameBattle(value.room, relay.room)) return 'room'
  if (value.press <= relay.press) return 'repeat'
  const requestId = MOVE_OR_SWITCH.exec(value.choice)?.[1]
  if (requestId === undefined) return 'kind'
  return Number(requestId) === relay.requestId ? undefined : 'late'
}

/**
 * The command for a value of `irv-choice`: `/choose` with a choice `MOVE_OR_SWITCH` takes for the open
 * request of the followed room, once per press. A press the relay judged by its choice counts as taken.
 * While the client is `offline` no command goes out and the press stays untaken: the client would
 * keep the command for later, when its turn may be over.
 */
export function commandFor(relay: Relay, value: unknown, offline = false): Judged {
  const press = pressOf(value)
  const refused = refusalOf(relay, value) ?? (offline ? 'offline' : undefined)
  const sent: SentValue = { version: RELAY_VERSION, press }
  if (refused === undefined) {
    const { choice } = value as ChoiceValue
    const { room = '' } = relay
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
