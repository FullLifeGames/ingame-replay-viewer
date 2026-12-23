// A running battle, kept from the messages Showdown's server sends to one player: the battle's own
// lines as a battle log, and the request the player has to answer. The server writes a whole part
// of the log and sends it at once, then the request that follows it.

import { Protocol } from '@pkmn/protocol'

import { NAMED_KINDS } from '../script/census'
import { dropReasonOf } from '../script/drops'
import type { LogLine } from '../script/lines'
import type { DroppedLine, DropReason, Player } from '../script/types'
import { messageOf, TO_PLAYER } from './message'

/** A running battle, as one player's connection sees it. */
export interface LiveBattle {
  /** The battle's own lines, whole parts only: the log `buildBattleScript` takes. */
  readonly log: string
  /** The room's lines, each with its reason. */
  readonly dropped: readonly Pick<DroppedLine, 'text' | 'reason'>[]
  /** The player's own side, from the first request on. A spectator gets no request. */
  readonly player?: Player | undefined
  /** The open request. While it is here, the log ends at this decision. */
  readonly request?: Protocol.Request | undefined
  /** The choice the server already holds, after a reload. */
  readonly choice?: string | undefined
  /** Why the server refused the last choice. */
  readonly error?: string | undefined
}

/** The battle before the server's first message. */
export const NO_BATTLE: LiveBattle = { log: '', dropped: [] }

/** The reasons of the lines a room adds; they stay out of the log, the same after a reload. */
const ROOM_REASONS: ReadonlySet<DropReason> = new Set(['chat', 'rejoin', 'timer', 'room'])

/** Whether a battle's log holds its end: a line names the winner, or says it was a tie, which
 * Showdown writes with no second pipe. */
export const hasEnded = (log: string): boolean => /^\|(?:win\||tie(?:\||$))/m.test(log)

/** Whether the battle has started within `text`, one line or more. */
const hasStarted = (text: string): boolean => `\n${text}\n`.includes('\n|start\n')

/** Why `line` stays out of the log, or undefined for a line the battle script answers for. */
function roomReasonOf(line: LogLine, started: boolean): DropReason | undefined {
  const reason = dropReasonOf(line, started)
  if (reason !== undefined) return ROOM_REASONS.has(reason) ? reason : undefined
  return line.key && NAMED_KINDS[line.key]?.group === 'not in a replay log' ? 'room' : undefined
}

type Decision = Omit<LiveBattle, 'log' | 'dropped'>

const isPlayer = (id: string | undefined): id is Player => id === 'p1' || id === 'p2'

/** The battle has moved on from the decision. */
const closed = ({ player }: Decision): Decision => ({ player })

/** The decision a request's JSON opens; an empty one closes the last. */
function asked(decision: Decision, json: string): Decision {
  if (json === '' || json === 'null') return closed(decision)
  const request = Protocol.parseRequest(json as Protocol.RequestJSON)
  const id = request.side?.id
  return { player: isPlayer(id) ? id : decision.player, request, error: decision.error }
}

/** Showdown's answers to a cancel or a change it does not take: the choice it holds stands. */
const CHOICE_STANDS = /^\[\w+ choice\] (?:Can't undo|Sorry, too late|There's nothing to)/

/**
 * The decision after an error: the simulator refuses a choice with `[Invalid choice]` or
 * `[Unavailable choice]`, and a room has other errors.
 */
const refused = (decision: Decision, error: string): Decision =>
  /^\[\w+ choice\]/.test(error) && !CHOICE_STANDS.test(error)
    ? { ...decision, choice: undefined, error }
    : decision

/** What the player's decision is after a line, from the text behind the line's kind. */
const DECISIONS: Partial<Record<Protocol.ArgName, (now: Decision, rest: string) => Decision>> = {
  '|t:|': closed,
  '|win|': closed,
  '|tie|': closed,
  '|request|': asked,
  '|sentchoice|': (now, choice) => ({ ...now, choice }),
  '|error|': refused,
}

function decisionAfter(decision: Decision, { key, text }: LogLine): Decision {
  const next = key && DECISIONS[key]
  return next ? next(decision, text.slice(key.length)) : decision
}

/** The battle after one message of the server, without the line that names its room. */
export function receive(battle: LiveBattle, text: string): LiveBattle {
  const { joins, toPlayer, lines, chat } = messageOf(text)
  const before = joins ? NO_BATTLE : battle
  const log: string[] = []
  const dropped = [...before.dropped]
  let started = hasStarted(before.log)
  let decision: Decision = before
  for (const line of lines) {
    const reason = roomReasonOf(line, started)
    if (reason === undefined) log.push(`${line.text}\n`)
    else dropped.push({ text: line.text, reason })
    started ||= hasStarted(line.text)
    if (toPlayer || !TO_PLAYER.has(line.key)) decision = decisionAfter(decision, line)
  }
  dropped.push(...chat.map((line) => ({ text: line.text, reason: 'chat' as const })))
  return { ...decision, log: before.log + log.join(''), dropped }
}
