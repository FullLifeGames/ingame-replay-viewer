// The button for the size of the frame in Showdown's battle room (#268), for both games. A made-up
// third game stands for them, as in room-page.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isRecord } from '../../live/relay'
import { fakePage } from './room-dom-testing'
import { type GameInRoom, roomPage } from './room-page'

function memory(first?: string) {
  const kept = new Map(first === undefined ? [] : [['irv-room-view', first]])
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  }
}

let store = memory()

vi.mock('../kept-file.ts', () => ({
  indexedBox: () => undefined,
  keptFile: () => ({
    read: () => Promise.resolve(undefined),
    write: () => Promise.resolve('kept'),
    forget: () => Promise.resolve(true),
  }),
}))

/** The page of a game called Tin in the room, with the add-on's port in its hand. */
function tin() {
  const page = fakePage(true, ['tin'])
  vi.stubGlobal('localStorage', store)
  const resized = vi.fn()
  window.addEventListener('resize', resized)
  let grown = () => false
  const focus = vi.fn()
  const away = vi.fn()
  const game: GameInRoom = {
    name: 'Tin',
    keptAs: 'tin',
    pickLine: 'Pick your Tin file.',
    licences: './papers.html',
    lines: [],
    passes: () => Promise.resolve(true),
    started: () => true,
    focus,
    away,
    sound: { hush: () => undefined, restore: () => undefined, silent: () => undefined },
    look: () => ({ note: undefined, over: false }),
    wake: () => undefined,
    fit: (larger) => {
      grown = larger
      return { look: () => undefined }
    },
  }
  roomPage(game)
  const { heard, say } = page.connect()
  const sizes = () =>
    heard.flatMap((each) =>
      isRecord(each) && (each.room === 'larger' || each.room === 'smaller') ? [each.room] : [],
    )
  const button = page.get('room-size')
  const shown = () => (button.hidden ? undefined : button.textContent)
  return { page, say, sizes, button, shown, focus, away, resized, grown: () => grown() }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  store = memory()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the size of the frame', () => {
  it('asks for the larger one by itself, once the port is there', () => {
    expect(tin().sizes()).toEqual(['larger'])
  })

  it('asks for the size that the browser keeps', () => {
    store = memory('{"size":"smaller","view":"both"}')
    expect(tin().sizes()).toEqual(['smaller'])
  })

  it('shows no button before the add-on answered, as with an older one', () => {
    const { shown, say, grown } = tin()
    expect(shown()).toBeUndefined()
    say('under')
    expect([shown(), grown()]).toEqual([undefined, false])
  })

  it('offers the other size for each answer, and none where the frame cannot grow', () => {
    const { shown, say, grown } = tin()
    say('grown')
    expect([shown(), grown()]).toEqual(['Smaller', true])
    say('grows')
    expect([shown(), grown()]).toEqual(['Larger', false])
    say('fixed')
    expect([shown(), grown()]).toEqual([undefined, false])
  })

  it('turns the choice at a press, keeps it and says it, and gives the game the keys', () => {
    const { button, shown, say, sizes, focus } = tin()
    say('grown')
    button.click()
    expect(sizes()).toEqual(['larger', 'smaller'])
    expect(store.kept.get('irv-room-view')).toBe('{"size":"smaller"}')
    expect(focus).toHaveBeenCalled()
    say('grows')
    expect(shown()).toBe('Larger')
    button.click()
    expect(sizes()).toEqual(['larger', 'smaller', 'larger'])
    expect(store.kept.get('irv-room-view')).toBe('{"size":"larger"}')
  })

  // After a scroll of the new client's column the frame "grows" with "larger" as the choice.
  it('says "larger" at a press on "Larger", even where that is the choice already', () => {
    const { button, say, sizes } = tin()
    say('grows')
    button.click()
    expect(sizes()).toEqual(['larger', 'larger'])
  })

  it('keeps the button away in full screen, where the frame fits as today', () => {
    const { page, shown, say, grown } = tin()
    say('grown')
    page.fullScreen(true)
    expect([shown(), grown()]).toEqual([undefined, false])
    page.fullScreen(false)
    expect([shown(), grown()]).toEqual(['Smaller', true])
  })

  it('has the game fit anew at each change of the rule it fits by', () => {
    const { say, resized } = tin()
    say('grows')
    expect(resized).not.toHaveBeenCalled()
    say('grown')
    expect(resized).toHaveBeenCalledTimes(1)
    say('grows')
    expect(resized).toHaveBeenCalledTimes(2)
  })

  // The page takes every word that it does not name as one on the frame's sight.
  it('takes the add-on’s answers for no word on the frame’s sight', () => {
    const { say, away } = tin()
    say('hidden')
    for (const word of ['grown', 'grows', 'fixed']) say(word)
    expect(away.mock.calls).toEqual([[true]])
  })
})
