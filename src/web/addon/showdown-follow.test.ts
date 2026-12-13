import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { anotherTab, inRoom, JOIN, liveTabs, MOVE, OTHER, ROOM, TURN } from './testing'

/** Every value the Showdown tab writes, as text, in order. */
function writesOf(tabs: ReturnType<typeof liveTabs>): string[] {
  const writes: string[] = []
  const store = tabs.showdownStore
  const set = store.set.bind(store)
  store.set = (key, value) => {
    writes.push(`${key} ${JSON.stringify(value)}`)
    set(key, value)
  }
  return writes
}

describe('the Showdown tab on every page of the client', () => {
  // Scene: the player pressed Join my battle first, then sits on Showdown's home page: the lobby
  // chats, a friend writes, the player watches a battle, and then their own battle opens.
  it('follows a battle that opens on Showdown’s home page', () => {
    const tabs = liveTabs()
    const writes = writesOf(tabs)
    tabs.addon.join()
    const press = tabs.clock.now()
    tabs.receive('>lobby\n|c| Carol|the lobby text', '|pm| Dave| Alice|the private text')
    tabs.receive(inRoom(JOIN, OTHER), inRoom(TURN, OTHER))
    tabs.addon.choose('move 1|7')
    expect(tabs.addon.sent()).toBeUndefined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    expect(tabs.addon.battle()).toEqual({
      version: RELAY_VERSION,
      room: ROOM,
      messages: [JOIN, MOVE],
      state: 'playing',
      claim: { tab: 'first', joined: tabs.clock.now(), press },
    })
    const written = writes.join('\n')
    for (const text of [OTHER, 'lobby', 'the lobby text', 'the private text', TURN]) {
      expect(written).not.toContain(JSON.stringify(text).slice(1, -1))
    }
    expect(writes.every((write) => write.startsWith(`${RELAY_KEYS.battle} `))).toBe(true)
    tabs.addon.choose('move 1|7')
    expect(tabs.sent.map(({ args }) => args)).toEqual([['/choose move 1|7', ROOM]])
  })

  // Scene: the server joins every connection of the player to a new battle, so each Showdown tab
  // open in the browser hears it.
  it('two Showdown tabs at home both hear the battle, and one press sends once', () => {
    const tabs = liveTabs()
    const second = anotherTab(tabs, 'second')
    tabs.addon.join()
    tabs.receive(inRoom(JOIN))
    tabs.clock.advance(5)
    second.receive(inRoom(JOIN))
    tabs.receive(inRoom(MOVE))
    second.receive(inRoom(MOVE))
    tabs.addon.choose('move 1|7')
    expect([tabs.sent.length, second.sent.length]).toEqual([0, 1])
    expect(tabs.addon.battle()?.claim?.tab).toBe('second')
  })

  // Scene: of two Showdown tabs in the battle, the one that held it closes; the other plays on.
  it('the other tab of the battle takes over at once when the tab that held it closes', () => {
    const tabs = liveTabs()
    const second = anotherTab(tabs, 'second')
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(1_000)
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    second.window.fire('pagehide')
    second.store.close()
    expect(tabs.addon.battle()).toMatchObject({
      state: 'playing',
      messages: [JOIN, MOVE],
      claim: { tab: 'first' },
    })
    tabs.receive(inRoom(TURN))
    expect(tabs.addon.battle()).toMatchObject({
      state: 'playing',
      messages: [JOIN, MOVE, TURN],
      claim: { tab: 'first' },
    })
    tabs.addon.choose('move 1|7')
    expect([tabs.sent.length, second.sent.length]).toEqual([1, 0])
  })

  // Scene: the tab whose own battle ended, and a tab of another room, leave a closed battle alone.
  it('a tab whose battle ended or that follows another room does not take over', () => {
    const tabs = liveTabs()
    const second = anotherTab(tabs, 'second')
    const third = anotherTab(tabs, 'third')
    tabs.receive(inRoom(JOIN), inRoom(MOVE), inRoom('|win|Bob'))
    third.receive(inRoom(JOIN, OTHER), inRoom(MOVE, OTHER))
    tabs.clock.advance(1_000)
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    second.window.fire('pagehide')
    second.store.close()
    expect(tabs.addon.battle()).toMatchObject({ state: 'closed', claim: { tab: 'second' } })
  })

  // Scene: the player reloads the tab that holds the battle: the other tab takes over while the
  // page loads, and the reloaded tab takes the battle back with its join.
  it('a reloaded tab takes the battle back from the tab that took over', () => {
    const tabs = liveTabs()
    const second = anotherTab(tabs, 'second')
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(1_000)
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    second.window.fire('pagehide')
    second.store.close()
    expect(tabs.addon.battle()?.claim?.tab).toBe('first')
    tabs.clock.advance(1_000)
    const reloaded = anotherTab(tabs, 'reloaded')
    reloaded.receive(inRoom(JOIN), inRoom(MOVE))
    expect(tabs.addon.battle()).toMatchObject({ state: 'playing', claim: { tab: 'reloaded' } })
    tabs.addon.choose('move 1|7')
    expect([tabs.sent.length, reloaded.sent.length]).toEqual([0, 1])
  })
})
