// What our stand-in for Showdown's client sends in the practice battle, after each message of the
// server and each press. At `/` it names the player, challenges the random player and moves to the
// battle's address; there it asks for a reload, as a player does on Showdown before joining with
// the add-on. At `/battle-…` it names the player again and joins the battle. Pure: the page
// (showdown.ts) runs the socket and the timer.

import { PRACTICE_FOE, PRACTICE_FORMAT } from './live-names'

/** A command for the server: `room|text`, with an empty room for a command outside any room. */
export interface Command {
  readonly room: string
  readonly text: string
}

/** What the stand-in tells the player after a step; showdown.ts holds the sentences. */
export type FlowNote =
  'ready' | 'challenged' | 'reload' | 'joining' | 'joined' | 'retrying' | 'name-kept' | 'gone'

export interface Flow {
  readonly name: string
  /** The battle this tab shows: from its address, or from the battle's start at `/`. */
  readonly room?: string
  readonly named: boolean
  /** The tab sent `/join` for its battle. */
  readonly joining: boolean
  /** How often the server said the name is taken. */
  readonly taken: number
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
}

/** The old connection may hold the name for a moment after a reload: try this often, this far apart. */
const NAME_TRIES = 5
const NAME_RETRY_MS = 1000

const BATTLE_ROOM = /^battle-[a-z0-9]+-\d+(?:-[a-z0-9]+)?$/
const PRACTICE_NAME = /^Practice \d{4}$/

/** Showdown's ID of a name: lower case letters and digits. */
const toId = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/** The name the session kept, or a new one. */
export const keptName = (stored: string | null | undefined, random: () => number): string =>
  stored !== null && stored !== undefined && PRACTICE_NAME.test(stored)
    ? stored
    : `Practice ${String(1000 + Math.floor(random() * 9000))}`

/** The flow at the address `path`: `/`, or `/battle-…` after the reload. */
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
  if (toId(first) !== toId(flow.name)) return { flow, commands: [] }
  if (kind === 'nametaken') return takenStep(flow)
  return kind === 'updateuser' && rest[0] === '1' ? namedStep(flow) : { flow, commands: [] }
}

/** Whether the room's first line says the tab cannot have the battle. */
const isGone = (first: string): boolean =>
  first === '|deinit' ||
  (first.startsWith('|noinit|') && !first.startsWith('|noinit|namerequired|'))

/** The step after a message of the room `room`. */
function roomStep(flow: Flow, room: string, lines: readonly string[]): Step {
  const none: Step = { flow, commands: [] }
  if (!BATTLE_ROOM.test(room) || (flow.room !== undefined && flow.room !== room)) return none
  if (isGone(lines[0] ?? '')) return { ...none, note: 'gone' }
  if (!lines.includes('|init|battle')) return none
  if (flow.room === undefined) {
    return { flow: { ...flow, room }, commands: [], note: 'reload', address: `/${room}` }
  }
  return { ...none, note: 'joined' }
}

/** Merges the step after one line into the steps before it. */
const merged = (before: Step, after: Step): Step => ({
  ...before,
  ...after,
  commands: [...before.commands, ...after.commands],
})

/** What the stand-in sends and says after one message of the server. */
export function flowOn(flow: Flow, text: string): Step {
  const lines = text.split('\n')
  const head = lines[0] ?? ''
  if (head.startsWith('>')) return roomStep(flow, head.slice(1), lines.slice(1))
  const none: Step = { flow, commands: [] }
  return lines.reduce((step, line) => merged(step, globalStep(step.flow, line)), none)
}

/** "Find a battle": a challenge to the random player, once the server knows the name. */
export function findBattle(flow: Flow): Step {
  if (!flow.named || flow.room !== undefined) return { flow, commands: [] }
  return {
    flow,
    commands: [global('/utm null'), global(`/challenge ${PRACTICE_FOE}, ${PRACTICE_FORMAT}`)],
    note: 'challenged',
  }
}

/** The name once more, after the server said it was taken. */
export const nameAgain = (flow: Flow): Step => ({ flow, commands: [nameCommand(flow)] })
