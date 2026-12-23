import { describe, expect, it } from 'vitest'

import type { Claim } from '../../live/claim'
import { RELAY_KEYS } from '../../live/relay'
import { anotherTab, inRoom, JOIN, liveTabs, MOVE, OTHER, ROOM, sharedLocks, TURN } from './testing'

const MINUTE = 60 * 1000

/** The browser grants a lock after the code that asked for it ends. */
const granted = () => new Promise((resolve) => setTimeout(resolve))

/** Our page and the Showdown tabs `first` and `second` in one battle; `second` joined last and
 * holds the claim. Each tab gets the browser's locks unless `locks` leaves them out. */
async function twoTabs({ locks = true }: { locks?: boolean } = {}) {
  const page = liveTabs()
  const browser = sharedLocks()
  const open = (name: string) => {
    const own = browser.tab()
    const tab = anotherTab(page, name, locks ? { locks: own } : undefined)
    /** The tab goes with no word: the browser frees its locks and no write of it arrives. */
    const crash = () => {
      tab.store.close()
      own.end()
    }
    return { ...tab, own, crash }
  }
  const first = open('first tab')
  first.receive(inRoom(JOIN), inRoom(MOVE))
  page.clock.advance(1_000)
  const second = open('second tab')
  second.receive(inRoom(JOIN), inRoom(MOVE))
  page.addon.join()
  await granted()
  const holder = () => page.addon.battle()?.claim?.tab
  return { page, addon: page.addon, clock: page.clock, first, second, open, holder }
}

describe('the last write of a closing Showdown tab that never arrives', () => {
  // Scene: the player closes the tab that held the battle, and the script manager loses its
  // `closed`. The other tab of the battle must play on without the player's help.
  it('lets the other tab take over and send the next press once', async () => {
    const { addon, first, second, holder } = await twoTabs()
    expect(holder()).toBe('second tab')
    second.store.set = () => undefined
    second.window.fire('pagehide')
    second.crash()
    await granted()
    expect(addon.battle()).toMatchObject({
      room: ROOM,
      state: 'playing',
      messages: [JOIN, MOVE],
      claim: { tab: 'first tab' },
    })
    addon.choose('move 1|7')
    expect([first.sent.length, second.sent.length]).toEqual([1, 0])
  })

  it('lets the other tab take over from a tab that crashed', async () => {
    const { first, second, holder } = await twoTabs()
    second.crash()
    await granted()
    expect(holder()).toBe('first tab')
    first.receive(inRoom(TURN))
    expect(holder()).toBe('first tab')
  })

  // Scene: the holder sits in the background with nothing to say; its battle waits for the foe.
  it('takes nothing from a tab that lives and is silent', async () => {
    const { addon, clock, first, second, holder } = await twoTabs()
    clock.advance(30 * MINUTE)
    first.receive(inRoom(TURN))
    await granted()
    expect(holder()).toBe('second tab')
    addon.choose('move 1|7')
    expect([first.sent.length, second.sent.length]).toEqual([0, 1])
  })

  // Scene: the player reloads the tab that held the battle: the other one plays while the page
  // loads, and the reloaded tab takes the battle back with its join.
  it('gives the battle back to the reloaded tab at its join', async () => {
    const { addon, clock, first, second, open, holder } = await twoTabs()
    second.crash()
    await granted()
    clock.advance(1_000)
    const reloaded = open('reloaded tab')
    reloaded.receive(inRoom(JOIN), inRoom(MOVE))
    await granted()
    expect(holder()).toBe('reloaded tab')
    addon.choose('move 1|7')
    expect([first.sent.length, reloaded.sent.length]).toEqual([0, 1])
    reloaded.crash()
    await granted()
    expect(holder()).toBe('first tab')
  })

  it('sends one command with three tabs of the battle', async () => {
    const { addon, clock, first, second, open, holder } = await twoTabs()
    clock.advance(1_000)
    const third = open('third tab')
    third.receive(inRoom(JOIN), inRoom(MOVE))
    await granted()
    expect(holder()).toBe('third tab')
    third.crash()
    await granted()
    expect(holder()).toBe('second tab')
    addon.choose('move 1|7')
    expect([first.sent.length, second.sent.length, third.sent.length]).toEqual([0, 1, 0])
  })

  it('leaves the battle alone from a tab whose battle ended or that plays another', async () => {
    const { first, second, open, holder } = await twoTabs()
    const other = open('other tab')
    other.receive(inRoom(JOIN, OTHER), inRoom(MOVE, OTHER))
    first.receive(inRoom('|\n|win|Alice'))
    second.crash()
    await granted()
    expect(holder()).toBe('second tab')
    expect(other.sent).toEqual([])
  })
})

describe('the lock of a Showdown tab', () => {
  // Scene: Showdown's page came over plain http, where the browser offers no locks.
  it('changes nothing in a browser without locks', async () => {
    const { page, first, second, holder } = await twoTabs({ locks: false })
    expect(page.addon.battle()?.claim).not.toHaveProperty('locked')
    second.crash()
    first.receive(inRoom(TURN))
    await granted()
    expect(holder()).toBe('second tab')
  })

  // Scene: the other tab still runs an add-on from before the lock, so its claim says nothing.
  it('waits for no tab whose claim names no lock', async () => {
    const { page, first, holder } = await twoTabs()
    const stored = page.shared.values.get(RELAY_KEYS.battle) as { claim: Claim }
    const claim = { tab: 'old add-on', joined: stored.claim.joined + 1, press: stored.claim.press }
    page.shared.tab().set(RELAY_KEYS.battle, { ...stored, claim })
    first.receive(inRoom(TURN))
    await granted()
    expect(holder()).toBe('old add-on')
  })

  it('names no lock in the claim when the browser refuses one', async () => {
    const page = liveTabs()
    const locks = { request: () => Promise.reject(new Error('no lock here')) }
    const tab = anotherTab(page, 'only tab', { locks })
    tab.receive(inRoom(JOIN), inRoom(MOVE))
    page.addon.join()
    await granted()
    expect(page.addon.battle()?.claim).toMatchObject({ tab: 'only tab' })
    expect(page.addon.battle()?.claim).not.toHaveProperty('locked')
  })

  // Scene: the player leaves Showdown's page and comes back through the browser's cache.
  it('goes with the page and comes back with it', async () => {
    const { addon, first, second, holder } = await twoTabs()
    expect(addon.battle()?.claim?.locked).toBe(true)
    second.window.fire('pagehide', true)
    await granted()
    expect(holder()).toBe('first tab')
    second.window.fire('pageshow', true)
    await granted()
    expect(addon.battle()).toMatchObject({
      state: 'playing',
      claim: { tab: 'second tab', locked: true },
    })
    addon.choose('move 1|7')
    expect([first.sent.length, second.sent.length]).toEqual([0, 1])
  })

  // Scene: the store is full when the tab gets its lock; the tab lives, so nobody may take over.
  it('stays with a tab whose write fails', async () => {
    const page = liveTabs()
    const browser = sharedLocks()
    const tab = anotherTab(page, 'only tab', { locks: browser.tab() })
    tab.receive(inRoom(JOIN), inRoom(MOVE))
    page.addon.join()
    tab.store.set = () => {
      throw new Error('the store is full')
    }
    await granted()
    expect(browser.held()).toEqual(['irv-tab-only tab'])
  })
})
