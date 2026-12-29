// The room's page says that its game waits for the battle to begin, so the add-on can clear
// Showdown's lead buttons (../addon/room-view.ts), with a made-up third game as in room-page.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isRecord } from '../../live/relay'
import { SAID } from '../practice/live-said'
import { fakePage } from './room-dom-testing'
import type { Note } from './room-note'
import { type GameInRoom, roomPage } from './room-page'
import { roomWords } from './room-words'

const kept = vi.hoisted(() => ({ file: undefined as File | undefined }))

vi.mock('../kept-file.ts', () => ({
  indexedBox: () => undefined,
  keptFile: () => ({
    read: () => Promise.resolve(kept.file),
    write: () => Promise.resolve('kept'),
    forget: () => Promise.resolve(true),
  }),
}))

const LOOK_MS = 500
const looks = (count = 1) => vi.advanceTimersByTimeAsync(count * LOOK_MS)

/** The page of a game called Tin in the room, with the line for the Showdown tab. */
function tin(more: Partial<GameInRoom> = {}) {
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
    ...more,
  }
  const room = roomPage(game)
  if (room === undefined) throw new Error('the page is not in the room')
  return { page, now, room }
}

/** The words on the wait among `heard`; the one on the frame's size is room-size.ts's. */
const waitWords = (heard: readonly unknown[]) =>
  heard.flatMap((each) =>
    isRecord(each) && each.room && each.room !== 'larger' ? [each.room] : [],
  )

/** The page with the add-on's port and its file, and the words it said so far. */
async function withFile(more?: Partial<GameInRoom>) {
  const made = tin(more)
  const { heard } = made.page.connect()
  made.room.picked(new File(['tin'], 'tin.bin'))
  const words = () => waitWords(heard)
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

  it('goes out at the connect, while the page reads the kept file', () => {
    const { page } = tin()
    const { heard } = page.connect()
    expect(heard).toContainEqual({ room: 'waiting' })
  })

  it('is taken back for the prompt, and goes out again with the picked file', async () => {
    const { page, room } = tin()
    const { heard } = page.connect()
    const words = () => waitWords(heard)
    room.takeKept(() => Promise.resolve())
    await looks()
    expect(words()).toEqual(['waiting', 'show'])
    room.picked(new File(['tin'], 'tin.bin'))
    await looks()
    expect(words()).toEqual(['waiting', 'show', 'waiting'])
  })

  // Scene: the kept file passes its check, and the page then cannot build the game from it.
  it('is taken back where the page refuses the kept file', async () => {
    kept.file = new File(['tin'], 'tin.bin')
    const { page, room } = tin()
    const { heard } = page.connect()
    room.takeKept(() => Promise.reject(new Error('no game in it')))
    await looks()
    expect(heard).toContainEqual({ room: 'show' })
    kept.file = undefined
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
    ['a game that is over', { over: true }],
    ['a started game', { started: true }],
  ] as const)('is taken back at %s', async (_name, change) => {
    const { now, words } = await withFile()
    Object.assign(now, change)
    await looks(2)
    expect(words()).toEqual(['waiting', 'show'])
  })

  // Scene: a low window, and the page builds its game from the kept file: the player has nothing to
  // do there, and Showdown's lead buttons stay free (#260).
  it('stays while the game names its work', async () => {
    const { now, words } = await withFile()
    now.note = { kind: 'busy', text: 'Building Tin.' }
    await looks(2)
    now.note = undefined
    await looks()
    expect(words()).toEqual(['waiting'])
  })

  // Scene: the player reloaded Showdown at turn 8, and the game starts and goes to that turn (#260).
  it('stays until a game that catches up stands at the turn', async () => {
    const at = { turn: false }
    const { now, words } = await withFile({ stands: () => at.turn })
    now.started = true
    await looks(2)
    expect(words()).toEqual(['waiting'])
    at.turn = true
    await looks()
    expect(words()).toEqual(['waiting', 'show'])
  })

  // Scene: the same with the turn named in the game's place, which the player only watches.
  it('stays while the game’s place names the turn it goes to', async () => {
    const { now, words } = await withFile({ stands: () => false })
    now.started = true
    now.note = { kind: 'going', text: 'Going to turn 8' }
    await looks(2)
    expect(words()).toEqual(['waiting'])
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

// Scene: right after the press the page reads the battle and has nothing to say yet. The line for
// the Showdown tab names that work, which the player does not have to read (#270).
describe('the word over the page’s own reading', () => {
  it('stays waiting over "Reading your battle from Showdown."', async () => {
    const { page, words } = await withFile()
    page.get('link').textContent = roomWords(SAID.noBattle)
    await looks(2)
    expect(words()).toEqual(['waiting'])
    page.get('link').textContent = roomWords(SAID.lapsed)
    await looks()
    expect(words()).toEqual(['waiting', 'show'])
  })
})
