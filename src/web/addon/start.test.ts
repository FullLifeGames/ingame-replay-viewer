import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import type { RoomHalf } from './room-half'
import { startAddon } from './start'
import { FakeClock, fakeClient, FakeWindow, sharedLocks, sharedStore } from './testing'

/** A tab of `win` with the add-on and a press of Join stored; the old client on the window. */
function started(win: FakeWindow) {
  const shared = sharedStore()
  const clock = new FakeClock()
  const fake = fakeClient()
  const own = fake.client.receive
  win.app = fake.client
  shared.values.set(RELAY_KEYS.wanted, { version: RELAY_VERSION, at: clock.now() })
  const rooms: RoomHalf[] = []
  const room = (half: RoomHalf) => rooms.push(half)
  startAddon(win, shared.tab(), { showdown: clock, page: clock.now, room })
  /** Whether the Showdown half put its wrapper on the client's `receive`. */
  const hooked = () => fake.client.receive !== own
  return { hooked, rooms }
}

/**
 * What a tab of `win` with no client writes in 10 s. A Showdown half would write that it found no
 * client; the press of Join is stored, so nothing holds the value back.
 */
function writtenWithNoClient(win: FakeWindow): string[] {
  const shared = sharedStore()
  const clock = new FakeClock()
  shared.values.set(RELAY_KEYS.wanted, { version: RELAY_VERSION, at: clock.now() })
  startAddon(win, shared.tab(), { showdown: clock, page: clock.now })
  clock.advance(10_000)
  return [...shared.values.keys()].filter((key) => key !== RELAY_KEYS.wanted)
}

describe('the add-on’s start', () => {
  // Scene: the Gen 5 page in live play at `/?live=1` carries our mark.
  it('starts the page half where our mark is', () => {
    const win = new FakeWindow({ mark: true, path: '/' })
    const tab = started(win)
    expect(win.irvAddon).toBeDefined()
    expect(tab.hooked()).toBe(false)
  })

  // Scene: the player opens Showdown at its home page, the teambuilder, or a battle's address.
  it.each(['/', '/teambuilder', '/battle-gen5ou-1'])(
    'starts the Showdown half on every page of Showdown’s client: %s',
    (path) => {
      const win = new FakeWindow({ path })
      expect(started(win).hooked()).toBe(true)
      expect(win.irvAddon).toBeUndefined()
    },
  )

  // Scene: the licences page sits beside our live page and carries no mark.
  it('starts nothing on a page of ours without the mark', () => {
    const win = new FakeWindow({ path: '/live/licences.html' })
    expect(started(win).hooked()).toBe(false)
    expect(win.irvAddon).toBeUndefined()
    expect(writtenWithNoClient(new FakeWindow({ path: '/live/licences.html' }))).toEqual([])
    expect(writtenWithNoClient(new FakeWindow({ path: '/' }))).toEqual([RELAY_KEYS.battle])
  })

  // Scene: the player opens a folder of Showdown's site, such as `/sprites/`, or an address the
  // site does not have. The server answers its directory listing or its 404 page: a web page that
  // loads no client, so it cannot say that Showdown changed its client.
  it('says nothing of the client on a page of Showdown that loads none', () => {
    for (const path of ['/sprites/', '/sprites/missing.png']) {
      const win = new FakeWindow({ path, clientPage: false })
      expect(writtenWithNoClient(win)).toEqual([])
    }
  })

  // Scene: the start page of the two windows (#247, scripts/live-start.ts) lies under the add-on's
  // match for the client's port and loads no client.
  it('does nothing on the start page', () => {
    const win = new FakeWindow({ path: '/start', clientPage: false })
    expect(writtenWithNoClient(win)).toEqual([])
  })

  // Scene: the player opens a sprite of Showdown's site in a tab of its own.
  it('starts nothing on a document that is no web page', () => {
    const image = () => new FakeWindow({ path: '/sprites/x.png', contentType: 'image/png' })
    expect(started(image()).hooked()).toBe(false)
    expect(writtenWithNoClient(image())).toEqual([])
  })

  // Scene: the second tab's half and the battle room's, each with its own name and lock.
  it('starts two Showdown halves in a tab of Showdown', () => {
    const [showdown, page] = [new FakeWindow(), new FakeWindow({ mark: true })]
    const locks = sharedLocks()
    showdown.navigator = { locks: locks.tab() }
    page.navigator = { locks: locks.tab() }
    expect(started(page).rooms).toHaveLength(0)
    expect(started(showdown).rooms).toHaveLength(1)
    return Promise.resolve().then(() => {
      expect(new Set(locks.held()).size).toBe(2)
    })
  })

  // Scene: an add-on without our page's address could open no frame.
  it('starts one half alone where the room has no view', () => {
    const win = new FakeWindow()
    const locks = sharedLocks()
    win.navigator = { locks: locks.tab() }
    const clock = new FakeClock()
    startAddon(win, sharedStore().tab(), { showdown: clock, page: clock.now })
    return Promise.resolve().then(() => {
      expect(locks.held()).toHaveLength(1)
    })
  })

  it('waits for the document before it chooses', () => {
    const page = new FakeWindow({ mark: true, readyState: 'loading' })
    started(page)
    expect(page.irvAddon).toBeUndefined()
    page.fire('DOMContentLoaded')
    expect(page.irvAddon).toBeDefined()
    const showdown = new FakeWindow({ readyState: 'loading' })
    const tab = started(showdown)
    expect(tab.hooked()).toBe(false)
    showdown.fire('DOMContentLoaded')
    expect(tab.hooked()).toBe(true)
  })
})
