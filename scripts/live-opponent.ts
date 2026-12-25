// The random player of the practice battle (#178): a guest on the local Showdown server
// (scripts/live-server.ts) that accepts every challenge and answers each request with a random pick
// of a seeded generator. It reads each battle message as the viewer does (src/live/battle.ts) and
// answers with src/live/answer.ts, so its choices are the ones the viewer would send. Given the
// run's key (scripts/live-server.ts), it signs its name and counts as registered, so it may chat in
// a battle; else it is a guest.
// src/live/ and src/script/ import without file extensions, as the page's bundler resolves them, so
// a script run with plain Node loads this module through Vite's module runner (`runnerImport`), as
// scripts/gen5-census.ts does.
import type { KeyObject } from 'node:crypto'

import { toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { answerTo, offerOf } from '../src/live/answer.ts'
import type { PlayerPick } from '../src/live/answer.ts'
import { hasEnded, NO_BATTLE, receive } from '../src/live/battle.ts'
import type { LiveBattle } from '../src/live/battle.ts'
import { drawPick, isDouble, type Sample } from '../src/live/draw.ts'
import { PRACTICE_FOE } from '../src/web/practice/live-names.ts'
import { signedAssertion } from './live-login.ts'

/** Random picks tried before the player leaves the pick to the server (`default`). */
const TRIES = 50
/** How often a turn's pick is a move rather than a switch. */
const MOVE_SHARE = 0.8
/** How often a move pick takes the gimmick that is on offer. */
const GIMMICK_SHARE = 0.25

/** A generator of numbers in [0, 1) that gives the same row for the same seed (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

function randomPick(request: Protocol.Request, random: () => number): PlayerPick {
  const below = (count: number) => Math.floor(random() * count)
  const team = request.side?.pokemon.length ?? 0
  if (request.requestType === 'team') return { kind: 'lead', slot: below(team) }
  if (request.requestType === 'move' && random() < MOVE_SHARE) {
    const slot = below(4)
    // The draw is made only when the request offers a gimmick, so a Gen 5 battle's seed gives
    // the picks it always gave, and a Gen 9 OU seed those of its Tera.
    const gimmick = offerOf(request, 0, [])
    return gimmick !== undefined && random() < GIMMICK_SHARE
      ? { kind: 'move', slot, gimmick }
      : { kind: 'move', slot }
  }
  return { kind: 'switch', slot: below(team) }
}

/** A random pick that the request allows, or undefined when none passes. */
export function allowedPick(
  request: Protocol.Request,
  random: () => number,
): PlayerPick | undefined {
  for (let tries = 0; tries < TRIES; tries += 1) {
    const pick = randomPick(request, random)
    if ('choice' in answerTo(request, pick)) return pick
  }
  return undefined
}

/** A random answer for each place of a double, which `answerAll` takes. */
function doubleChoice(request: Protocol.Request, random: () => number): string | undefined {
  const sample: Sample = (list) => list[Math.floor(random() * list.length)] as (typeof list)[number]
  const drawn = drawPick(request, sample)
  return drawn && `${drawn.choice}|${String(request.rqid)}`
}

/** A random choice the request allows, the server's own pick when none passes, none for a wait.
 * A double draws for both places; a single's picks stay as its seed gave them. */
export function pickChoice(request: Protocol.Request, random: () => number): string | undefined {
  if (request.requestType === 'wait') return undefined
  if (isDouble(request)) return doubleChoice(request, random) ?? `default|${String(request.rqid)}`
  const pick = allowedPick(request, random)
  const answer = pick === undefined ? undefined : answerTo(request, pick)
  return answer !== undefined && 'choice' in answer
    ? answer.choice
    : `default|${String(request.rqid)}`
}

interface OpponentSocket {
  send(data: string): void
  close(): void
}

/** Opens the socket; each frame the server sends goes to `onFrame`. */
type Connect = (url: string, onFrame: (frame: string) => void) => OpponentSocket

const connectWebSocket: Connect = (url, onFrame) => {
  const socket = new WebSocket(url)
  socket.addEventListener('message', ({ data }) => {
    if (typeof data === 'string') onFrame(data)
  })
  return socket
}

export interface OpponentOptions {
  /** The local server's port; the player connects to 127.0.0.1 alone. */
  port: number
  seed?: number
  name?: string
  connect?: Connect
  /** The private half of the run's key: the player signs its name with it. */
  signInKey?: KeyObject
  /** The team it takes into a challenge of a format, packed, asked at each one: none declines the
   * challenge. Without this option it takes no team, for a random format. */
  team?: (format: string) => string | undefined
  /** Called once a battle has ended, before the player leaves its room. */
  onEnd?: (room: string, battle: LiveBattle) => void
}

export interface Opponent {
  /** Resolves once the server knows the player by its name. */
  readonly named: Promise<void>
  /** Sends a command or text to a room; the room '' is the server itself. */
  send(room: string, text: string): void
  /** Sends `text` to a room's chat, a leading slash as text. */
  say(room: string, text: string): void
  stop(): void
}

interface Room {
  battle: LiveBattle
  /** The request ID the player answered, and the one it left to the server. */
  answered?: number
  defaulted?: number
}

/** A choice refused in this message, which the player answers with the server's own pick. */
const isRefused = (body: string, battle: LiveBattle): boolean =>
  battle.error !== undefined && body.split('\n').some((line) => line.startsWith('|error|['))

/** The command that answers the room's open request, if one is due; marks it in `room`. */
function answerOf(room: Room, body: string, random: () => number): string | undefined {
  const { request } = room.battle
  if (request === undefined || request.requestType === 'wait') return undefined
  if (isRefused(body, room.battle) && room.defaulted !== request.rqid) {
    room.defaulted = request.rqid
    return `/choose default|${String(request.rqid)}`
  }
  if (room.answered === request.rqid) return undefined
  room.answered = request.rqid
  const choice = pickChoice(request, random)
  return choice === undefined ? undefined : `/choose ${choice}`
}

/**
 * The command that names the player for the connection's `challenge`: signed with `key`
 * (scripts/live-login.ts), or a guest's without one.
 */
function nameCommand(name: string, challenge: string, key: KeyObject | undefined): string {
  if (key === undefined) return `/trn ${name},0,`
  return `/trn ${name},1,${signedAssertion(challenge, name, key)}`
}

/** How the player names itself and what it takes into a challenge. */
interface Self {
  readonly name: string
  readonly key: KeyObject | undefined
  readonly team: OpponentOptions['team'] | undefined
}

/** The answer to a challenge from `challenger` in `format`: its team, or none for a random
 * format, then yes; a format the team option has none for is declined. */
function accepted(challenger: string, format: string, team: Self['team']): string[] {
  const packed = team?.(format)
  if (team !== undefined && packed === undefined) return [`/reject ${challenger}`]
  return [`/utm ${packed ?? 'null'}`, `/accept ${challenger}`]
}

/** The reply to a private message `|pm|first|second|text`: a challenge to the player, answered. */
function challengeReply(from: string, to: string, text: string, { name, team }: Self): string[] {
  const format = /^\/challenge ([^|]+)/.exec(text)?.[1]
  if (format === undefined || toID(to) !== toID(name) || toID(from) === toID(name)) return []
  return accepted(from.slice(1), format, team)
}

/** What the player sends for a line outside any room, and whether the line names it. */
function serverReply(line: string, self: Self): { commands: string[]; named: boolean } {
  const { name, key } = self
  const [, kind, first = '', second = '', ...rest] = line.split('|')
  const me = toID(name)
  if (kind === 'challstr') return { commands: [nameCommand(name, second, key)], named: false }
  if (kind === 'updateuser') return { commands: [], named: toID(first) === me && second === '1' }
  const commands = kind === 'pm' ? challengeReply(first, second, rest.join('|'), self) : []
  return { commands, named: false }
}

/** Starts the random player: it names itself, accepts challenges and plays each battle to its end. */
export function startOpponent(options: OpponentOptions): Opponent {
  const {
    port,
    seed = 1,
    name = PRACTICE_FOE,
    connect = connectWebSocket,
    signInKey,
    team,
    onEnd,
  } = options
  const self: Self = { name, key: signInKey, team }
  const random = seededRandom(seed)
  const rooms = new Map<string, Room>()
  const left = new Set<string>()
  let isNamed: () => void = () => undefined
  const named = new Promise<void>((resolve) => {
    isNamed = resolve
  })
  const send = (room: string, text: string) => {
    socket.send(`${room}|${text}`)
  }

  const onGlobal = (line: string) => {
    const { commands, named: names } = serverReply(line, self)
    for (const command of commands) send('', command)
    if (names) isNamed()
  }

  const onBattle = (id: string, body: string) => {
    if (left.has(id)) return
    const room: Room = rooms.get(id) ?? { battle: NO_BATTLE }
    room.battle = receive(room.battle, body)
    rooms.set(id, room)
    if (hasEnded(room.battle.log)) {
      onEnd?.(id, room.battle)
      rooms.delete(id)
      left.add(id)
      send(id, '/leave')
      return
    }
    const command = answerOf(room, body, random)
    if (command !== undefined) send(id, command)
  }

  const onFrame = (frame: string) => {
    const [head = '', ...lines] = frame.split('\n')
    if (head.startsWith('>battle-')) onBattle(head.slice(1), lines.join('\n'))
    else if (!head.startsWith('>')) for (const line of frame.split('\n')) onGlobal(line)
  }

  const socket = connect(`ws://127.0.0.1:${String(port)}/showdown/websocket`, onFrame)
  return {
    named,
    send,
    say: (room, text) => {
      send(room, text.startsWith('/') ? `/${text}` : text)
    },
    stop: () => {
      socket.close()
    },
  }
}
