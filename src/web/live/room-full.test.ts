// The full screen of the page in the battle room (#257): the page alone enters and leaves it. The
// core of Black 2 calls `document.exitFullscreen()` by itself when its layout changes.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakePage } from './room-dom-testing'
import { type GameInRoom, roomPage } from './room-page'

vi.mock('../kept-file.ts', () => ({
  indexedBox: () => undefined,
  keptFile: () => ({
    read: () => Promise.resolve(undefined),
    write: () => Promise.resolve('kept'),
    forget: () => Promise.resolve(true),
  }),
}))

/** The page of a game called Tin with two views, in the battle room or in a tab of its own. */
function tin(framed = true, browser: () => void = () => undefined) {
  const page = fakePage(framed, ['tin'])
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined })
  browser()
  const game: GameInRoom = {
    name: 'Tin',
    keptAs: 'tin',
    pickLine: 'Pick your Tin file.',
    licences: './papers.html',
    lines: [],
    passes: () => Promise.resolve(true),
    started: () => true,
    focus: () => undefined,
    sound: { hush: () => undefined, restore: () => undefined, silent: () => undefined },
    look: () => ({ note: undefined, over: false }),
    wake: () => undefined,
    fit: () => ({ look: () => undefined }),
    views: { place: page.get('tin') as unknown as HTMLElement, turned: () => undefined },
  }
  roomPage(game)
  return page
}

/** The same in the battle room, under the buttons of Showdown, and in full screen by the button. */
function full() {
  const page = tin()
  const { say } = page.connect()
  say('under')
  page.get('room-full').click()
  expect(document.fullscreenElement).not.toBeNull()
  return page
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the full screen of the page in the battle room', () => {
  it('stays when the core asks to leave it', async () => {
    full()
    await document.exitFullscreen()
    expect(document.fullscreenElement).not.toBeNull()
  })

  it.each(['room-full', 'room-view', 'room-back'])('ends at a press of #%s', (id) => {
    const page = full()
    page.get(id).click()
    expect(document.fullscreenElement).toBeNull()
  })

  it('leaves a tab of its own the full screen of the browser', async () => {
    const page = tin(false)
    page.fullScreen(true)
    await document.exitFullscreen()
    expect(document.fullscreenElement).toBeNull()
  })

  it('stands without it in a browser that has none', () => {
    const page = tin(true, () => {
      Object.assign(document, { fullscreenEnabled: false, exitFullscreen: undefined })
    })
    expect(page.get('room-full').hidden).toBe(true)
  })
})
