// Our stand-in for Showdown's client in the practice battle. It sets `window.app` (or `window.PS`,
// the new client's object, when the session asks for it) with `receive` and `send`, and its socket
// calls `receive` through that object for every message, as both of Showdown's clients do, so the
// add-on's wrapper sees each one. It offers the sample teams (/teams.json) and tells the stand-in
// server which one the player took, so the random player takes another. It shows the battle's
// lines and the lead buttons at Team Preview; the player picks every later turn on the live page.

import { element } from './elements'
import {
  FORMAT_LABELS,
  PICKED_TEAM_PATH,
  PRACTICE_FOE,
  PRACTICE_TEAMS_PATH,
  SHOWDOWN_SOCKET,
} from './live-names'
import { findBattle, flowOn, keptName, nameAgain, pickLead, startFlow } from './showdown-flow'
import type { Flow, FlowNote, Step } from './showdown-flow'

interface StandIn {
  receive(text: string): void
  send(text: string, room: string): void
}

type ClientName = 'app' | 'PS'

/** A sample team as the stand-in server gives it: its name and its sets, packed. */
interface Team {
  readonly name: string
  readonly format: string
  readonly team: string
}
type ClientWindow = Window & { app?: StandIn; PS?: StandIn }

/** The session keeps the name, so a reload signs in as the same player, and the client's kind. */
const NAME_KEY = 'practice-name'
const CLIENT_KEY = 'practice-client'

/** Showdown's client loads for longer than the add-on takes to find it: connect after this. */
const CONNECT_AFTER_MS = 250
const LOG_LINES = 200

const NOTES: Record<FlowNote, (name: string) => string> = {
  ready: (name) => `You play as ${name}. Press Find a battle.`,
  challenged: () =>
    `You challenged ${PRACTICE_FOE}. Showdown checks both teams first, which can take half a minute.`,
  lead: () => 'Pick your lead.',
  joining: () => 'Joining your battle.',
  joined: () => 'You are in your battle. Play your turns on the live page.',
  retrying: () => 'Your old connection still holds your name. Trying again.',
  'name-kept': () => 'The server kept your name for the old connection. Start a new battle.',
  gone: () => 'The practice server has no such battle. Start a new one.',
}
const CLOSED = 'The practice server closed the connection. Reload this tab.'

const view = {
  status: element('showdown', 'status', HTMLParagraphElement),
  start: element('showdown', 'start', HTMLParagraphElement),
  find: element('showdown', 'find', HTMLButtonElement),
  team: element('showdown', 'team', HTMLSelectElement),
  leads: element('showdown', 'leads', HTMLDivElement),
  client: element('showdown', 'client', HTMLSelectElement),
  log: element('showdown', 'log', HTMLPreElement),
}

const shown: string[] = []

function show(...lines: string[]): void {
  shown.push(...lines)
  shown.splice(0, Math.max(0, shown.length - LOG_LINES))
  view.log.textContent = shown.join('\n')
}

/** The lines of a battle message worth reading; a request shows as its kind alone. */
const battleLines = (text: string): string[] =>
  text
    .split('\n')
    .slice(1)
    .filter((line) => line !== '' && line !== '|')
    .map((line) => (line.startsWith('|request|') ? '|request|…' : line))

const clientName = (): ClientName => (sessionStorage.getItem(CLIENT_KEY) === 'new' ? 'PS' : 'app')

/** Notes after which the player starts over at `/`. */
const STUCK: ReadonlySet<FlowNote> = new Set(['gone', 'name-kept'])

/** Shows what a step tells the player. */
function say(step: Step, name: string): void {
  if (step.note !== undefined) {
    view.status.textContent = NOTES[step.note](name)
    view.start.hidden = !STUCK.has(step.note)
  }
  if (step.popup !== undefined) view.status.textContent = step.popup
  if (step.address !== undefined) history.replaceState(null, '', step.address)
}

/** A format's words for the team select: its label, or its ID for a format the page does not know. */
const labelOf = (format: string): string =>
  (FORMAT_LABELS as Readonly<Record<string, string | undefined>>)[format] ?? format

/** The sample teams in the team select; none when the stand-in server gives none. */
async function loadTeams(): Promise<Team[]> {
  const answer = await fetch(PRACTICE_TEAMS_PATH)
  const teams = answer.ok ? ((await answer.json()) as Team[]) : []
  view.team.replaceChildren(
    ...teams.map(
      ({ name, format }, index) => new Option(`${labelOf(format)}: ${name}`, String(index)),
    ),
  )
  view.team.disabled = teams.length === 0
  return teams
}

/** The lead buttons of Team Preview: one per member, in the team's order. */
function drawLeads(names: readonly string[], onPick: (slot: number) => void): void {
  view.leads.replaceChildren(
    ...names.map((name, slot) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = name
      button.addEventListener('click', () => {
        onPick(slot)
      })
      return button
    }),
  )
}

/** Opens the socket; each message goes to the client's `receive`, looked up on the window. */
function connect(win: ClientWindow, which: ClientName): WebSocket {
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(`${scheme}//${location.host}${SHOWDOWN_SOCKET}`)
  socket.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (typeof event.data === 'string') win[which]?.receive(event.data)
  })
  socket.addEventListener('close', () => {
    view.status.textContent = CLOSED
    view.find.disabled = true
  })
  return socket
}

function standIn(win: ClientWindow, which: ClientName): void {
  const name = keptName(sessionStorage.getItem(NAME_KEY), Math.random)
  sessionStorage.setItem(NAME_KEY, name)
  let flow: Flow = startFlow(location.pathname, name)
  let challenged = false
  let socket: WebSocket | undefined
  let teams: Team[] = []

  const apply = (step: Step) => {
    flow = step.flow
    for (const { room, text } of step.commands) client.send(text, room)
    say(step, name)
    if (step.leads !== undefined)
      drawLeads(step.leads, (slot) => {
        apply(pickLead(flow, slot))
      })
    view.leads.hidden = flow.lead === undefined
    challenged = (challenged || step.note === 'challenged') && step.popup === undefined
    const findable = teams.length > 0 && findBattle(flow, '').commands.length > 0
    view.find.disabled = challenged || !findable
    if (step.retryInMs === undefined) return
    window.setTimeout(() => {
      apply(nameAgain(flow))
    }, step.retryInMs)
  }

  const client: StandIn = {
    receive: (text) => {
      if (text.startsWith('>battle-')) show(...battleLines(text))
      apply(flowOn(flow, text))
    },
    send: (text, room) => {
      if (socket?.readyState !== WebSocket.OPEN) {
        show(`(not sent, no connection) ${text}`)
        return
      }
      socket.send(`${room}|${text}`)
      if (room !== '') show(`» ${text}`)
    },
  }
  win[which] = client
  view.find.addEventListener('click', () => {
    const index = Number(view.team.value)
    view.find.disabled = true
    void fetch(`${PICKED_TEAM_PATH}${String(index)}`, { method: 'POST' }).then(() => {
      const picked = teams[index]
      apply(findBattle(flow, picked?.team ?? 'null', picked?.format))
    })
  })
  void loadTeams().then((loaded) => {
    teams = loaded
    apply({ flow, commands: [] })
  })
  window.setTimeout(() => {
    socket = connect(win, which)
  }, CONNECT_AFTER_MS)
}

view.client.value = clientName() === 'PS' ? 'new' : 'old'
view.client.addEventListener('change', () => {
  sessionStorage.setItem(CLIENT_KEY, view.client.value)
  location.reload()
})
standIn(window, clientName())
