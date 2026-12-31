import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { hearWords, PORT_MS, sayWord, TO_PAGE } from '../live/room-port'
import { portStore } from './port-store'
import { frameLink } from './room-link'
import { portsQuiet } from './testing'

const WANTED = { version: RELAY_VERSION, at: 1 }
const open: MessagePort[] = []

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

// An open port keeps vitest's worker alive.
afterEach(() => {
  vi.useRealTimers()
  for (const port of open.splice(0)) port.close()
})

/** The add-on's side of a frame, and the ports it handed out. */
function link() {
  const store = portStore('showdown')
  const handed: MessagePort[] = []
  const heard = {
    answered: vi.fn(),
    silent: vi.fn(),
    back: vi.fn(),
    closed: vi.fn(),
    waits: vi.fn<(on: boolean | undefined) => void>(),
    answers: vi.fn(),
    view: vi.fn<(view: string) => void>(),
    stand: vi.fn<(word: string) => void>(),
    size: vi.fn<(word: string) => void>(),
  }
  const made = frameLink({
    store,
    hand: (port) => {
      handed.push(port)
      open.push(port)
    },
    heard,
  })
  return { store, handed, heard, made }
}

/** Our page in the frame: it takes the last port, as `room-page.ts` does. */
function pageOn(handed: readonly MessagePort[]) {
  const port = handed.at(-1)
  if (port === undefined) throw new Error('no port came')
  const store = portStore('page')
  const words: string[] = []
  hearWords(port, TO_PAGE, (word) => words.push(word))
  store.connect(port)
  return { port, store, words }
}

describe('the port to the frame', () => {
  it('goes out at each load of the frame, with what the store holds', async () => {
    const { store, handed, heard, made } = link()
    expect(handed).toHaveLength(0)
    store.set(RELAY_KEYS.wanted, WANTED)
    made.loaded()
    const first = pageOn(handed)
    await portsQuiet()
    expect(first.store.get(RELAY_KEYS.wanted)).toEqual(WANTED)
    expect(heard.answered).toHaveBeenCalledTimes(1)
    made.loaded()
    const second = pageOn(handed)
    await portsQuiet()
    expect(handed).toHaveLength(2)
    expect(second.store.get(RELAY_KEYS.wanted)).toEqual(WANTED)
    expect(heard.answered).toHaveBeenCalledTimes(2)
  })

  it('carries the words both ways', async () => {
    const { handed, heard, made } = link()
    // Before the page answers nobody hears a word.
    made.say('hidden')
    made.loaded()
    made.say('focus')
    const page = pageOn(handed)
    await portsQuiet()
    made.say('shown')
    sayWord(page.port, 'back')
    sayWord(page.port, 'close')
    await portsQuiet()
    expect(page.words).toEqual(['shown'])
    expect(heard.back).toHaveBeenCalledOnce()
    expect(heard.closed).toHaveBeenCalledOnce()
  })
})

describe('the page’s wait for the battle', () => {
  it('is heard, and so is its end', async () => {
    const { handed, heard, made } = link()
    made.loaded()
    const page = pageOn(handed)
    sayWord(page.port, 'waiting')
    sayWord(page.port, 'show')
    await portsQuiet()
    expect(heard.waits.mock.calls).toEqual([[undefined], [true], [false]])
    expect(heard.back).not.toHaveBeenCalled()
    expect(heard.closed).not.toHaveBeenCalled()
  })

  it('brings the view of the page', async () => {
    const { handed, heard, made } = link()
    made.loaded()
    const { port } = pageOn(handed)
    for (const word of ['inside', 'top', 'both'] as const) sayWord(port, word)
    await portsQuiet()
    expect(heard.answers).toHaveBeenCalledOnce()
    expect(heard.view.mock.calls).toEqual([['top'], ['both']])
    expect(heard.waits.mock.calls).toEqual([[undefined]])
  })

  it('brings the size that the player wants, which says nothing of the wait', async () => {
    const { handed, heard, made } = link()
    made.loaded()
    const { port } = pageOn(handed)
    for (const word of ['larger', 'smaller'] as const) sayWord(port, word)
    await portsQuiet()
    expect(heard.size.mock.calls).toEqual([['larger'], ['smaller']])
    expect(heard.waits.mock.calls).toEqual([[undefined]])
  })

  // Scene: the page reloads itself while the add-on has its word that it waits.
  it('ends with each load of the frame', async () => {
    const { handed, heard, made } = link()
    made.loaded()
    sayWord(pageOn(handed).port, 'waiting')
    await portsQuiet()
    made.loaded()
    expect(heard.waits).toHaveBeenLastCalledWith(undefined)
  })
})

describe('a frame that stays silent', () => {
  // Scene: the page server is down, so the frame shows the browser's error page or never loads.
  it('is told once after its time, with a load or without one', () => {
    const never = link()
    vi.advanceTimersByTime(PORT_MS - 1)
    expect(never.heard.silent).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(never.heard.silent).toHaveBeenCalledOnce()

    const mute = link()
    vi.advanceTimersByTime(PORT_MS / 2)
    mute.made.loaded()
    vi.advanceTimersByTime(PORT_MS - 1)
    expect(mute.heard.silent).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(mute.heard.silent).toHaveBeenCalledOnce()
  })

  it('is not told once the page answered', async () => {
    const { handed, heard, made } = link()
    made.loaded()
    pageOn(handed)
    await portsQuiet()
    vi.advanceTimersByTime(2 * PORT_MS)
    expect(heard.silent).not.toHaveBeenCalled()
  })

  // Scene: a slow line; the page answers after the sentence stands.
  it('still answers late', async () => {
    const { handed, heard, made } = link()
    made.loaded()
    vi.advanceTimersByTime(PORT_MS)
    expect(heard.silent).toHaveBeenCalledOnce()
    pageOn(handed)
    await portsQuiet()
    expect(heard.answered).toHaveBeenCalledOnce()
  })

  it('is told no more once the frame is taken down', async () => {
    const { handed, heard, made } = link()
    made.loaded()
    const page = pageOn(handed)
    made.end()
    sayWord(page.port, 'back')
    await portsQuiet()
    vi.advanceTimersByTime(PORT_MS)
    expect(heard.silent).not.toHaveBeenCalled()
    expect(heard.answered).not.toHaveBeenCalled()
    expect(heard.back).not.toHaveBeenCalled()
  })
})

describe('a join that lies in the port as the frame ends', () => {
  it('does not reach the tab’s store', async () => {
    const { store, handed, made } = link()
    made.loaded()
    const page = pageOn(handed)
    await portsQuiet()
    page.store.set(RELAY_KEYS.wanted, WANTED)
    made.end()
    await portsQuiet()
    expect(store.get(RELAY_KEYS.wanted)).toBeUndefined()
  })
})
