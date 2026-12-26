// The close that the bar of the room's page offers once a battle ended and its game never started
// (#260), with a made-up third game. The page's own join runs as in the games' pages: it sees the
// battle's end first and lets the battle go, which empties the tab's store.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import type { Addon } from '../addon/page'
import { joinGame } from './join'
import { fakePage } from './room-dom-testing'
import { type GameInRoom, roomPage } from './room-page'
import { SHOWDOWNS_VIEW } from './room-port'

vi.mock('../kept-file.ts', () => ({ indexedBox: () => undefined, keptFile: () => undefined }))

const LOOK_MS = 500
const look = () => vi.advanceTimersByTimeAsync(LOOK_MS)

/** The page of a game called Tin in the room, with the add-on's port and the way back. */
function tin() {
  const page = fakePage(true, ['talk'])
  const now = { started: false, takes: false, catchesUp: false, note: undefined, over: false }
  const game: GameInRoom = {
    name: 'Tin',
    keptAs: 'tin',
    pickLine: 'Pick your Tin file.',
    licences: './papers.html',
    lines: ['talk'],
    passes: () => Promise.resolve(true),
    started: () => now.started,
    takes: () => now.takes,
    catchesUp: () => now.catchesUp,
    focus: () => undefined,
    sound: { hush: () => undefined, restore: () => undefined, silent: () => undefined },
    look: () => now,
    wake: () => undefined,
    fit: () => ({ look: () => undefined }),
  }
  roomPage(game)
  const { heard, say, tell } = page.connect()
  const said: string[] = []
  /** The page has its game file and joins, as `main.ts` of each game does. */
  const join = () => {
    const { irvAddon: addon } = window as unknown as { irvAddon: Addon }
    const none = () => undefined
    const live = { receive: none, rejoin: none, answered: none, own: none, choices: () => [] }
    joinGame({ addon, live, say: (line) => void said.push(line), wait: none }).join()
  }
  /** The add-on writes the battle's messages into the tab's store. */
  const battle = (...messages: string[]) => {
    const value = { version: RELAY_VERSION, room: 'battle-gen3ou-1', messages, state: 'playing' }
    tell({ key: RELAY_KEYS.battle, value })
  }
  return { back: page.get('room-back'), now, heard, say, said, join, battle }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the way back once the battle has ended', () => {
  // Scene: your game file is kept, and the other player forfeits at Team Preview.
  it.each(['|win|Ann', '|tie'])('offers the close at %s once the page has joined', async (end) => {
    const { back, battle, join, said } = tin()
    join()
    battle('|init|battle\n|teampreview', '|c|Ann|I will win|now')
    await look()
    expect(back.textContent).toBe(SHOWDOWNS_VIEW)
    battle('|init|battle\n|teampreview', `|\n${end}`)
    await look()
    expect(said.at(-1)).toMatch(/won|tie/)
    expect(back.textContent).toBe('Close the game')
  })

  // Scene: the other player forfeits while you still look for your game file. Nothing of the battle
  // is in the store then, and the add-on says that it ended.
  it('offers the close at the add-on’s word before the page has joined', async () => {
    const { back, say } = tin()
    await look()
    expect(back.textContent).toBe(SHOWDOWNS_VIEW)
    say('ended')
    await look()
    expect(back.textContent).toBe('Close the game')
  })

  // Scene: the battle ends while the game loads. It plays the end.
  it('waits for a game that has taken the battle and still loads', async () => {
    const { back, now, battle, join, say } = tin()
    join()
    now.takes = true
    battle('|init|battle\n|turn|8', '|\n|win|Ann')
    say('ended')
    await look()
    expect(back.textContent).toBe(SHOWDOWNS_VIEW)
  })

  // Scene: you reload in turn 9, and your foe forfeits while the game is on its way.
  it.each([false, true])('offers the close while it catches up, started: %s', async (started) => {
    const { back, now, heard, battle, join } = tin()
    join()
    Object.assign(now, { started, takes: true, catchesUp: true })
    battle('|init|battle\n|turn|9')
    await look()
    expect(back.textContent).toBe(SHOWDOWNS_VIEW)
    battle('|init|battle\n|turn|9', '|\n|win|Ann')
    await look()
    expect(back.textContent).toBe('Close the game')
    // The game stands at the turn and plays the end: the close stays.
    Object.assign(now, { started: true, catchesUp: false })
    await look()
    expect(back.textContent).toBe('Close the game')
    back.click()
    expect(heard.at(-1)).toEqual({ room: 'close' })
  })

  it('leaves a game that plays to end the battle in its own time', async () => {
    const { back, now, heard, battle, join } = tin()
    join()
    now.started = true
    battle('|init|battle\n|turn|1', '|\n|win|Ann')
    await look()
    expect(back.textContent).toBe(SHOWDOWNS_VIEW)
    back.click()
    expect(heard.at(-1)).toEqual({ room: 'back' })
    now.over = true
    await look()
    expect(back.textContent).toBe('Close the game')
  })
})
