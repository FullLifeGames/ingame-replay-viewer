// The close that the bar of the room's page offers once a battle ended and its game never started
// (#260), with a made-up third game.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { fakePage } from './room-dom-testing'
import { type GameInRoom, roomPage } from './room-page'
import { SHOWDOWNS_VIEW } from './room-port'

vi.mock('../kept-file.ts', () => ({ indexedBox: () => undefined, keptFile: () => undefined }))

const LOOK_MS = 500
const look = () => vi.advanceTimersByTimeAsync(LOOK_MS)

/** The page of a game called Tin in the room, with the add-on's port and the way back. */
function tin() {
  const page = fakePage(true, ['talk'])
  const now = { started: false, note: undefined, over: false }
  const game: GameInRoom = {
    name: 'Tin',
    keptAs: 'tin',
    pickLine: 'Pick your Tin file.',
    licences: './papers.html',
    lines: ['talk'],
    passes: () => Promise.resolve(true),
    started: () => now.started,
    focus: () => undefined,
    sound: { hush: () => undefined, restore: () => undefined, silent: () => undefined },
    look: () => now,
    wake: () => undefined,
    fit: () => ({ look: () => undefined }),
  }
  roomPage(game)
  const { heard, tell } = page.connect()
  /** The add-on writes the battle's messages into the tab's store. */
  const battle = (...messages: string[]) => {
    const value = { version: RELAY_VERSION, room: 'battle-gen3ou-1', messages, state: 'playing' }
    tell({ key: RELAY_KEYS.battle, value })
  }
  return { back: page.get('room-back'), now, heard, battle }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the way back once the battle has ended', () => {
  // Scene: the other player forfeits while you still look for your game file.
  it.each(['|win|Ann', '|tie'])('offers the close at %s before the game started', async (end) => {
    const { back, battle } = tin()
    battle('|init|battle\n|turn|1', '|c|Ann|I will win|now')
    await look()
    expect(back.textContent).toBe(SHOWDOWNS_VIEW)
    battle('|init|battle\n|turn|1', `|\n${end}`)
    await look()
    expect(back.textContent).toBe('Close the game')
  })

  it('leaves a game that plays to end the battle in its own time', async () => {
    const { back, now, heard, battle } = tin()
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
