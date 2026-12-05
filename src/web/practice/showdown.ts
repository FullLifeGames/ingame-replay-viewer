// Our stand-in for Showdown's client in the practice battle. It sets `window.app` (or `window.PS`,
// the new client's object, when the session asks for it) with `receive` and `send`, and its socket
// calls `receive` through that object for every message, as both of Showdown's clients do, so the
// add-on's wrapper sees each one. It shows the battle's lines; the player picks on the live page.

import { element } from './elements'
import { PRACTICE_FOE, SHOWDOWN_SOCKET } from './live-names'
import { findBattle, flowOn, keptName, nameAgain, startFlow } from './showdown-flow'
import type { Flow, FlowNote, Step } from './showdown-flow'

interface StandIn {
  receive(text: string): void
  send(text: string, room: string): void
}

type ClientName = 'app' | 'PS'
type ClientWindow = Window & { app?: StandIn; PS?: StandIn }

/** The session keeps the name, so a reload signs in as the same player, and the client's kind. */
const NAME_KEY = 'practice-name'
const CLIENT_KEY = 'practice-client'

/** Showdown's client loads for longer than the add-on takes to find it: connect after this. */
const CONNECT_AFTER_MS = 250
const LOG_LINES = 200

const NOTES: Record<FlowNote, (name: string) => string> = {
  ready: (name) => `You play as ${name}. Press Find a battle.`,
  challenged: () => `You challenged ${PRACTICE_FOE}. The battle starts once it accepts.`,
  reload: () => 'Reload this tab now, as you would on Showdown.',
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

  const apply = (step: Step) => {
    flow = step.flow
    for (const { room, text } of step.commands) client.send(text, room)
    say(step, name)
    challenged ||= step.note === 'challenged'
    view.find.disabled = challenged || findBattle(flow).commands.length === 0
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
    apply(findBattle(flow))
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
