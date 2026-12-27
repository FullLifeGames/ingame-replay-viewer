// What our stand-in for Showdown's client sends in the practice battle, after each message of the
// server and each press. At `/` it names the player, challenges the random player with the team the
// player chose and moves to the battle's address; at Team Preview it offers the lead and sends the
// player's pick. The add-on follows the battle from its start, so nothing asks for a reload (ADR
// 0011). After a reload at `/battle-…` it names the player again and joins the battle. Pure: the
// page (showdown.ts) runs the socket and the timer.

import { toID } from '@pkmn/dex'
import { Protocol } from '@pkmn/protocol'

import { answerTo } from '../../live/answer'
import { BATTLE_ROOM } from '../../live/relay'
import { PRACTICE_FOE, PRACTICE_FORMAT } from './live-names'

/** A command for the server: `room|text`, with an empty room for a command outside any room. */
export interface Command {
  readonly room: string
  readonly text: string
}

/** What the stand-in tells the player after a step; showdown.ts holds the sentences. */
export type FlowNote =
  'ready' | 'challenged' | 'lead' | 'joining' | 'joined' | 'retrying' | 'name-kept' | 'gone'

type TeamRequest = Extract<Protocol.Request, { requestType: 'team' }>

export interface Flow {
  readonly name: string
  /** The battle this tab shows: from its address, or from the battle's start at `/`. */
  readonly room?: string
  readonly named: boolean
  /** The tab sent `/join` for its battle. */
  readonly joining: boolean
  /** How often the server said the name is taken. */
  readonly taken: number
  /** The challenge took no team, so no Team Preview follows its battle's start. */
  readonly random?: boolean
  /** The open request of Team Preview, until the player picks the lead. */
  readonly lead?: TeamRequest | undefined
}

export interface Step {
  readonly flow: Flow
  readonly commands: readonly Command[]
  readonly note?: FlowNote | undefined
  /** The battle's address, to show without loading it. */
  readonly address?: string
  /** Try the name again after this long. */
  readonly retryInMs?: number
  /** A pop-up of the server, with its line breaks. */
  readonly popup?: string
  /** The team's names at Team Preview, in its order: the lead to pick. */
  readonly leads?: readonly string[]
}

/** The old connection may hold the name for a moment after a reload: try this often, this far apart. */
const NAME_TRIES = 5
const NAME_RETRY_MS = 1000

const PRACTICE_NAME = /^Practice \d{4}$/

/** The name the session kept, or a new one. */
export const keptName = (stored: string | null | undefined, random: () => number): string =>
  stored !== null && stored !== undefined && PRACTICE_NAME.test(stored)
    ? stored
    : `Practice ${String(1000 + Math.floor(random() * 9000))}`

/** The flow at the address `path`: `/`, or `/battle-…` after a reload. */
export function startFlow(path: string, name: string): Flow {
  const room = path.slice(1)
  const flow = { name, named: false, joining: false, taken: 0 }
  return BATTLE_ROOM.test(room) ? { ...flow, room } : flow
}

const global = (text: string): Command => ({ room: '', text })
const nameCommand = ({ name }: Flow): Command => global(`/trn ${name},0,`)

/** The step after the server took the name: at a battle's address, the join. */
function namedStep(flow: Flow): Step {
  const named = { ...flow, named: true }
  if (flow.room === undefined) {
    return { flow: named, commands: [], note: flow.named ? undefined : 'ready' }
  }
  if (flow.joining) return { flow: named, commands: [] }
  const joining = { ...named, joining: true }
  return { flow: joining, commands: [global(`/join ${flow.room}`)], note: 'joining' }
}

function takenStep(flow: Flow): Step {
  const taken = { ...flow, taken: flow.taken + 1 }
  return taken.taken > NAME_TRIES
    ? { flow: taken, commands: [], note: 'name-kept' }
    : { flow: taken, commands: [], note: 'retrying', retryInMs: NAME_RETRY_MS }
}

/** The step after a line outside any room. */
function globalStep(flow: Flow, line: string): Step {
  const [, kind, first = '', ...rest] = line.split('|')
  if (kind === 'challstr') return { flow, commands: [nameCommand(flow)] }
  if (kind === 'popup') {
    return { flow, commands: [], popup: [first, ...rest].join('|').replaceAll('||', '\n') }
  }
  if (toID(first) !== toID(flow.name)) return { flow, commands: [] }
  if (kind === 'nametaken') return takenStep(flow)
  return kind === 'updateuser' && rest[0] === '1' ? namedStep(flow) : { flow, commands: [] }
}

/** Whether the room's first line says the tab cannot have the battle. */
const isGone = (first: string): boolean =>
  first === '|deinit' ||
  (first.startsWith('|noinit|') && !first.startsWith('|noinit|namerequired|'))

/** Merges the step after one line into the steps before it. */
const merged = (before: Step, after: Step): Step => ({
  ...before,
  ...after,
  commands: [...before.commands, ...after.commands],
})

/** The open request of Team Preview in a message, unless the server holds the player's pick. */
function teamRequest(lines: readonly string[]): TeamRequest | undefined {
  if (lines.some((line) => line.startsWith('|sentchoice|'))) return undefined
  const json = lines.find((line) => line.startsWith('|request|'))?.slice('|request|'.length)
  if (json === undefined || json === '') return undefined
  const request = Protocol.parseRequest(json as Protocol.RequestJSON)
  return request.requestType === 'team' ? request : undefined
}

/** The step after the battle's start: at `/` the battle's address, after a reload the join. */
const initStep = (flow: Flow, room: string): Step =>
  flow.room === undefined
    ? {
        flow: { ...flow, room },
        commands: [],
        address: `/${room}`,
        ...(flow.random === true ? { note: 'joined' } : {}),
      }
    : { flow, commands: [], note: 'joined' }

/** The step after a message that may hold Team Preview's request: the lead to pick. */
function leadStep(flow: Flow, lines: readonly string[]): Step {
  const lead = teamRequest(lines)
  if (lead === undefined) return { flow, commands: [] }
  const leads = lead.side.pokemon.map(({ name }) => name)
  return { flow: { ...flow, lead }, commands: [], note: 'lead', leads }
}

/** The step after a message of the room `room`. */
function roomStep(flow: Flow, room: string, lines: readonly string[]): Step {
  const none: Step = { flow, commands: [] }
  if (!BATTLE_ROOM.test(room) || (flow.room !== undefined && flow.room !== room)) return none
  if (isGone(lines[0] ?? '')) return { ...none, note: 'gone' }
  const started = lines.includes('|init|battle') ? initStep(flow, room) : none
  return merged(started, leadStep(started.flow, lines))
}

/** What the stand-in sends and says after one message of the server. */
export function flowOn(flow: Flow, text: string): Step {
  const lines = text.split('\n')
  const head = lines[0] ?? ''
  if (head.startsWith('>')) return roomStep(flow, head.slice(1), lines.slice(1))
  const none: Step = { flow, commands: [] }
  return lines.reduce((step, line) => merged(step, globalStep(step.flow, line)), none)
}

/** "Find a battle": a challenge to the random player with `team`, packed, in `format` (the team's
 * own), once the server knows the name. A random format's team is `null`. */
export function findBattle(flow: Flow, team: string, format = PRACTICE_FORMAT): Step {
  if (!flow.named || flow.room !== undefined) return { flow, commands: [] }
  return {
    flow: { ...flow, random: team === 'null' },
    commands: [global(`/utm ${team}`), global(`/challenge ${PRACTICE_FOE}, ${format}`)],
    note: 'challenged',
  }
}

/** The lead the player picked at Team Preview, by its place from 0. */
export function pickLead(flow: Flow, slot: number): Step {
  const { lead, room } = flow
  const none: Step = { flow, commands: [] }
  if (lead === undefined || room === undefined) return none
  const answer = answerTo(lead, { kind: 'lead', slot })
  if (!('choice' in answer)) return none
  return {
    flow: { ...flow, lead: undefined },
    commands: [{ room, text: `/choose ${answer.choice}` }],
    note: 'joined',
  }
}

/** The name once more, after the server said it was taken. */
export const nameAgain = (flow: Flow): Step => ({ flow, commands: [nameCommand(flow)] })
