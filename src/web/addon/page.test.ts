import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { ADDON_EVENT, startPageHalf } from './page'
import { FakeWindow, inRoom, JOIN, liveTabs, MOVE, ROOM, sharedStore, TURN } from './testing'

const OTHER = 'battle-gen5ou-1000000002'

describe('the battle our page reads', () => {
  it('lets nothing out before the press, then the whole battle', () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(TURN), inRoom(MOVE))
    expect([...tabs.shared.values.keys()]).toEqual([])
    expect(tabs.addon.battle()).toBeUndefined()
    tabs.addon.join()
    expect(tabs.addon.battle()).toEqual({
      version: RELAY_VERSION,
      room: ROOM,
      messages: [JOIN, TURN, MOVE],
      state: 'playing',
      claim: { tab: 'first', joined: tabs.clock.now(), press: tabs.clock.now() },
    })
  })

  it('keeps another room’s text, a private message and the login lines in the tab', () => {
    const tabs = liveTabs()
    tabs.addon.join()
    const outside = [
      '|pm| Alice| Bob|hi',
      '|challstr|4|abc',
      '|updateuser| Bob|1|1|{}',
      '>lobby\n|c| Alice|hi',
    ]
    const others = [inRoom(JOIN, OTHER), inRoom(TURN, OTHER), inRoom('|c| Alice|hi', OTHER)]
    tabs.receive(...outside, inRoom(JOIN), inRoom(MOVE), ...others)
    expect(tabs.addon.battle()?.messages).toEqual([JOIN, MOVE])
    const stored = JSON.stringify([...tabs.shared.values.values()])
    for (const text of ['abc', '|pm|', 'updateuser', 'lobby', OTHER]) {
      expect(stored, text).not.toContain(text)
    }
  })

  it('deletes the battle at the end', () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    tabs.addon.choose('move 1|7')
    expect(tabs.shared.values.size).toBe(4)
    tabs.addon.leave()
    expect([...tabs.shared.values.keys()]).toEqual([])
    tabs.receive(inRoom(TURN))
    tabs.showdown.fire('pagehide')
    expect([...tabs.shared.values.keys()]).toEqual([])
  })

  it('tells our page of each change', () => {
    const tabs = liveTabs()
    const changes: unknown[] = []
    tabs.addon.onChange(() => changes.push(tabs.addon.sent()?.press ?? tabs.addon.battle()?.state))
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    tabs.addon.choose('move 1|7')
    expect(changes).toContain(1)
    expect(changes).toContain('playing')
  })

  it('counts the presses on from the stored ones after a reload of our page', () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    expect(tabs.addon.choose('move 1|7')).toBe(1)
    const page = new FakeWindow({ mark: true })
    startPageHalf(page, tabs.shared.tab(), tabs.clock.now)
    expect(page.irvAddon?.choose('move 2|7')).toBe(2)
    expect(page.irvAddon?.sent()).toEqual({ version: RELAY_VERSION, press: 2 })
    expect(tabs.sent.map(({ args }) => args[0])).toEqual(['/choose move 1|7', '/choose move 2|7'])
  })
})

describe('the page half', () => {
  it('does nothing on a page without the mark', () => {
    const page = new FakeWindow()
    startPageHalf(page, sharedStore().tab(), () => 0)
    expect(page.irvAddon).toBeUndefined()
    expect(page.events).toEqual([])
  })

  it('offers its API once the page has loaded', () => {
    const page = new FakeWindow({ mark: true, readyState: 'loading' })
    startPageHalf(page, sharedStore().tab(), () => 0)
    expect(page.irvAddon).toBeUndefined()
    page.fire('DOMContentLoaded')
    expect(page.irvAddon?.version).toBe(RELAY_VERSION)
    expect(page.events).toEqual([ADDON_EVENT])
  })

  it('reads no value of another version', () => {
    const store = sharedStore().tab()
    const page = new FakeWindow({ mark: true })
    startPageHalf(page, store, () => 0)
    store.set(RELAY_KEYS.battle, { version: 2, room: ROOM, messages: [], state: 'playing' })
    store.set(RELAY_KEYS.sent, 'sent')
    expect(page.irvAddon?.battle()).toBeUndefined()
    expect(page.irvAddon?.sent()).toBeUndefined()
  })
})
