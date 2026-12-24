import type { BrowserContext } from '@playwright/test'
import { describe, expect, it } from 'vitest'

import { socketAllowed, watchPageSockets } from '../e2e/live-tabs'
import {
  CLIENT_CHOICES,
  parseClient,
  portsFor,
  PRACTICE_PORTS,
  showdownSetup,
  showdownTab,
  socketOf,
} from './gen5-live-practice-driver'
import { teamLine } from './live-team-line'
import { packedTeams } from './live-teams'

const PAGE = 'http://gen5.localhost:5183'
const PAGE_SOCKET = 'ws://gen5.localhost:5183/'
const STAND_IN = 'http://127.0.0.1:5187'
const CLIENT = 'http://127.0.0.1:5192'

// Scene: the builder starts the practice run with `--client old`; the run plays the battle in
// Showdown's own client instead of the stand-in, and refuses a client it does not know.
describe('parseClient', () => {
  it('takes stand-in, old and new, and the stand-in when none is given', () => {
    expect(CLIENT_CHOICES).toEqual(['stand-in', 'old', 'new'])
    for (const choice of CLIENT_CHOICES) expect(parseClient(choice)).toBe(choice)
    expect(parseClient(undefined)).toBe('stand-in')
  })

  it('refuses any other client by name', () => {
    expect(() => parseClient('beta')).toThrow(/--client takes stand-in, old or new, not "beta"/)
    expect(() => parseClient('')).toThrow(/not ""/)
  })
})

describe('portsFor', () => {
  it('gives the stand-in today’s ports and the real clients the client’s port beside them', () => {
    expect(PRACTICE_PORTS).toEqual({ page: 5186, standIn: 5187, showdown: 5191, client: 5192 })
    expect(portsFor('stand-in')).toEqual({ page: 5186, standIn: 5187, showdown: 5191 })
    expect(portsFor('old')).toEqual(PRACTICE_PORTS)
    expect(portsFor('new')).toEqual(PRACTICE_PORTS)
  })
})

// Scene: the browser of the run reaches the Gen 5 page and the Showdown tab's origin alone, and
// only the sockets of the client in play.
describe('showdownSetup', () => {
  it('lets the stand-in reach its own origin and its one socket, as today', () => {
    const setup = showdownSetup('stand-in', PAGE, PAGE_SOCKET)
    expect(setup.origin).toBe(STAND_IN)
    expect(setup.origins).toEqual([PAGE, STAND_IN])
    expect(setup.sockets).toEqual(['ws://127.0.0.1:5187/showdown/websocket', PAGE_SOCKET])
    expect(setup.header).toEqual({ practiceOrigin: STAND_IN })
  })

  it('opens no socket of the page’s own for a built page (#194)', () => {
    const { sockets } = showdownSetup('new', PAGE)
    expect(sockets).toEqual(['ws://127.0.0.1:5192/showdown/websocket'])
  })

  it('lets the old client reach its origin and its SockJS socket alone', () => {
    const setup = showdownSetup('old', PAGE, PAGE_SOCKET)
    expect(setup.origin).toBe(CLIENT)
    expect(setup.origins).toEqual([PAGE, CLIENT])
    expect(setup.header).toEqual({ clientOrigin: CLIENT })
    const allowed = (url: string) => socketAllowed(setup.sockets, url)
    expect(allowed('ws://127.0.0.1:5192/showdown/482/a1b2c3d4/websocket')).toBe(true)
    expect(allowed(PAGE_SOCKET)).toBe(true)
    expect(allowed('ws://127.0.0.1:5192/showdown/websocket')).toBe(false)
    expect(allowed('ws://127.0.0.1:5191/showdown/482/a1b2c3d4/websocket')).toBe(false)
    expect(allowed('ws://127.0.0.1:5192/showdown/482/a.b/websocket')).toBe(false)
    expect(allowed('ws://203.0.113.9/showdown/482/a1b2c3d4/websocket')).toBe(false)
    expect(allowed('ws://127.0.0.1:5192/showdown/482/a1b2c3d4/websocket/x')).toBe(false)
  })

  // Scene: the run serves the pages under a host name that is no secure context (#185).
  it('serves the Showdown tab under the host it is given', () => {
    const setup = showdownSetup('old', 'http://gen5.test:5186', undefined, 'gen5.test')
    expect(setup.origin).toBe('http://gen5.test:5192')
    expect(setup.header).toEqual({ clientOrigin: 'http://gen5.test:5192' })
    const allowed = (url: string) => socketAllowed(setup.sockets, url)
    expect(allowed('ws://gen5.test:5192/showdown/482/a1b2c3d4/websocket')).toBe(true)
    expect(allowed('ws://127.0.0.1:5192/showdown/482/a1b2c3d4/websocket')).toBe(false)
    expect(allowed('ws://gen5xtest:5192/showdown/482/a1b2c3d4/websocket')).toBe(false)
  })

  it('lets the new client reach its origin and its plain socket alone', () => {
    const setup = showdownSetup('new', PAGE, PAGE_SOCKET)
    expect(setup.origins).toEqual([PAGE, CLIENT])
    expect(setup.header).toEqual({ clientOrigin: CLIENT })
    const allowed = (url: string) => socketAllowed(setup.sockets, url)
    expect(allowed('ws://127.0.0.1:5192/showdown/websocket')).toBe(true)
    expect(allowed('ws://127.0.0.1:5192/showdown/482/a1b2c3d4/websocket')).toBe(false)
  })
})

// Scene: the player's window of Showdown came over https (#248), so its client dials `wss`.
describe('socketOf', () => {
  it('names the secure socket of each client where asked, at the same host and port', () => {
    const host = '127.0.0.1:5195'
    const own = 'wss://127.0.0.1:5195/showdown/websocket'
    const sockjs = 'wss://127.0.0.1:5195/showdown/482/a1b2c3d4/websocket'
    expect(socketAllowed([socketOf('new', host, 'wss')], own)).toBe(true)
    expect(socketAllowed([socketOf('old', host, 'wss')], sockjs)).toBe(true)
    for (const url of [own, sockjs]) {
      const plain = url.replace(/^wss/, 'ws')
      expect(
        socketAllowed([socketOf('new', host, 'wss'), socketOf('old', host, 'wss')], plain),
      ).toBe(false)
    }
  })
})

describe('socketAllowed', () => {
  it('compares a string entry with the address without its query, and tests a pattern', () => {
    expect(socketAllowed(['ws://a.test/s'], 'ws://a.test/s?x=1')).toBe(true)
    expect(socketAllowed(['ws://a.test/s'], 'ws://a.test/s/')).toBe(false)
    expect(socketAllowed([/^ws:\/\/a\.test\/\d+$/], 'ws://a.test/12?y')).toBe(true)
    expect(socketAllowed([], 'ws://a.test/s')).toBe(false)
  })
})

// Scene: the new client opens its socket in a worker, where the context's routing does not see it;
// the run still lists it when it is not on the list.
describe('watchPageSockets', () => {
  it('lists each socket of a page that the list does not allow, once', () => {
    type Listener = (value: unknown) => void
    const pages: Listener[] = []
    const context = {
      on: (event: string, listener: Listener) => {
        if (event === 'page') pages.push(listener)
      },
    }
    const listed: string[] = []
    watchPageSockets(context as unknown as BrowserContext, ['ws://a.test/s'], (url) => {
      if (!listed.includes(url)) listed.push(url)
    })
    const sockets: Listener[] = []
    const tab = {
      on: (event: string, listener: Listener) => event === 'websocket' && sockets.push(listener),
    }
    for (const listener of pages) listener(tab)
    for (const url of ['ws://a.test/s', 'ws://b.test/w', 'ws://b.test/w']) {
      for (const listener of sockets) listener({ url: () => url })
    }
    expect(listed).toEqual(['ws://b.test/w'])
  })
})

// Scene: the player's first sample team waits in the client's teambuilder, as a team the player
// saved for Gen 5 OU.
describe('teamLine', () => {
  const [first] = packedTeams()

  it('writes the first sample team as the clients’ storage line for Gen 5 OU', () => {
    if (first === undefined) throw new Error('no sample team')
    expect(teamLine(first)).toBe(`gen5ou]${first.name}|${first.team}`)
    expect(teamLine(first).split('\n')).toHaveLength(1)
  })

  it('writes a Gen 9 team under its own format', () => {
    const gen9 = packedTeams().find(({ format }) => format === 'gen9ou')
    if (gen9 === undefined) throw new Error('no Gen 9 sample team')
    expect(teamLine(gen9)).toBe(`gen9ou]${gen9.name}|${gen9.team}`)
  })

  it('refuses a name the line cannot hold', () => {
    for (const name of ['a/b', 'a|b', 'a\nb']) {
      expect(() => teamLine({ name, format: 'gen5ou', team: 'x' })).toThrow(
        /cannot hold the team name/,
      )
    }
  })
})

// Scene: each client of the run has its own driver for the Showdown tab.
describe('showdownTab', () => {
  it('names one driver per client, each with the tab’s acts', () => {
    const [team] = packedTeams()
    if (team === undefined) throw new Error('no sample team')
    for (const choice of CLIENT_CHOICES) {
      const tab = showdownTab(choice, CLIENT, team)
      expect(tab.kind).toBe(choice)
      const acts = [
        'findBattle',
        'reload',
        'close',
        'crash',
        'reopen',
        'ownChoice',
        'name',
        'frame',
      ]
      for (const act of acts) expect(typeof tab[act as keyof typeof tab], act).toBe('function')
    }
  })
})
