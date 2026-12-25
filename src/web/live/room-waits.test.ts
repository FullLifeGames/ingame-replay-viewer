// The room's page says that its game waits for the battle to begin, so the add-on can clear
// Showdown's lead buttons (../addon/room-view.ts), with a made-up third game as in room-page.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isRecord } from '../../live/relay'
import { fakePage } from './room-dom-testing'
import type { Note } from './room-note'
import { type GameInRoom, roomPage } from './room-page'

vi.mock('../kept-file.ts', () => ({
  indexedBox: () => undefined,
  keptFile: () => ({
    read: () => Promise.resolve(undefined),
    write: () => Promise.resolve('kept'),
    forget: () => Promise.resolve(true),
  }),
}))

const LOOK_MS = 500
const looks = (count = 1) => vi.advanceTimersByTimeAsync(count * LOOK_MS)

/** The page of a game called Tin in the room, with the line for the Showdown tab. */
function tin() {
  const page = fakePage(true, ['link'])
  const now = { started: false, note: undefined as Note | undefined, over: false }
  const game: GameInRoom = {
    name: 'Tin',
    keptAs: 'tin',
    pickLine: 'Pick your Tin file.',
    licences: './papers.html',
    lines: ['link'],
    passes: () => Promise.resolve(true),
    started: () => now.started,
    focus: () => undefined,
    sound: { hush: () => undefined, restore: () => undefined, silent: () => undefined },
    look: () => now,
    wake: () => undefined,
    fit: () => ({ look: () => undefined }),
  }
  const room = roomPage(game)
  if (room === undefined) throw new Error('the page is not in the room')
  return { page, now, room }
}

/** The page with the add-on's port and its file, and the words it said so far. */
async function withFile() {
  const made = tin()
  const { heard } = made.page.connect()
  made.room.picked(new File(['tin'], 'tin.bin'))
  const words = () => heard.flatMap((each) => (isRecord(each) && each.room ? [each.room] : []))
  await looks()
  return { ...made, words }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the word that the game waits', () => {
  it('goes out once, when the page has its file and nothing to say', async () => {
    const { words } = await withFile()
    await looks(3)
    expect(words()).toEqual(['waiting'])
  })

  it('does not go out before the file', async () => {
    const { page } = tin()
    const { heard } = page.connect()
    await looks(3)
    expect(heard).toEqual([{ content: [] }])
  })

  it('goes out once the port comes, however late', async () => {
    const { page, room } = tin()
    room.picked(new File(['tin'], 'tin.bin'))
    await looks(2)
    const { heard } = page.connect()
    await looks()
    expect(heard).toContainEqual({ room: 'waiting' })
  })

  it.each([
    ['a sentence in the game’s place', { note: { kind: 'failed', text: 'Tin broke.' } }],
    ['work that the game names', { note: { kind: 'busy', text: 'Building Tin.' } }],
    ['a game that is over', { over: true }],
    ['a started game', { started: true }],
  ] as const)('is taken back at %s', async (_name, change) => {
    const { now, words } = await withFile()
    Object.assign(now, change)
    await looks(2)
    expect(words()).toEqual(['waiting', 'show'])
  })

  it('is taken back while the line for the Showdown tab holds a sentence', async () => {
    const { page, words } = await withFile()
    page.get('link').textContent = 'Start or open your battle on Showdown.'
    await looks()
    page.get('link').textContent = ''
    await looks()
    expect(words()).toEqual(['waiting', 'show', 'waiting'])
  })
})
