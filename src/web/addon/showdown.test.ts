import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { clientOf, wrapReceive } from './client'
import { startPageHalf } from './page'
import { startShowdownHalf } from './showdown'
import {
  addonOf,
  anotherTab,
  FakeClock,
  fakeClient,
  FakeWindow,
  inRoom,
  JOIN,
  liveTabs,
  MOVE,
  OTHER,
  ROOM,
  sharedStore,
  TURN,
} from './testing'

describe('the Showdown client the add-on hooks', () => {
  it('finds the old client and the new one', () => {
    const old = new FakeWindow()
    old.app = fakeClient().client
    const next = new FakeWindow()
    next.PS = fakeClient().client
    expect(clientOf(old)).toBe(old.app)
    expect(clientOf(next)).toBe(next.PS)
    expect(clientOf(new FakeWindow())).toBeUndefined()

    const late = new FakeWindow()
    const clock = new FakeClock()
    const { client, received } = fakeClient()
    const own = client.receive
    startShowdownHalf(late, sharedStore().tab(), clock)
    clock.advance(80)
    late.PS = client
    clock.advance(20)
    expect(client.receive).not.toBe(own)
    client.receive(inRoom(JOIN))
    expect(received).toHaveLength(1)
    expect(clock.running).toBe(0)
  })

  it('says after 10 s that it found no client, once a press is there', () => {
    const shared = sharedStore()
    const clock = new FakeClock()
    startShowdownHalf(new FakeWindow(), shared.tab(), clock, 'first')
    const page = new FakeWindow({ mark: true })
    startPageHalf(page, shared.tab(), clock.now)
    clock.advance(9_980)
    const press = clock.now()
    addonOf(page).join()
    expect(addonOf(page).battle()).toBeUndefined()
    clock.advance(20)
    expect(addonOf(page).battle()).toEqual({
      version: RELAY_VERSION,
      messages: [],
      state: 'unknown-client',
      claim: { tab: 'first', joined: 0, press },
    })
    expect(clock.running).toBe(0)
  })

  it('calls the client’s own receive first and returns its result', () => {
    const { client, received } = fakeClient()
    const order: string[] = []
    const own = client.receive
    client.receive = function (this: unknown, ...args: unknown[]) {
      order.push('client')
      return own.apply(this, args)
    }
    wrapReceive(client, () => order.push('ours'))
    expect(client.receive('text', 2)).toBe('handled')
    expect(received).toEqual([{ self: client, args: ['text', 2] }])
    expect(order).toEqual(['client', 'ours'])

    const tabs = liveTabs()
    tabs.addon.join()
    tabs.showdownStore.set = () => {
      throw new Error('the store is full')
    }
    expect(tabs.client.receive(inRoom(JOIN))).toBe('handled')
    expect(tabs.received.at(-1)?.args).toEqual([inRoom(JOIN)])
  })

  it('keeps a wrapper set before ours', () => {
    const shared = sharedStore()
    const clock = new FakeClock()
    const window = new FakeWindow()
    const { client, received } = fakeClient()
    const seen: unknown[] = []
    const own = client.receive
    client.receive = function (this: unknown, ...args: unknown[]) {
      seen.push(args[0])
      return own.apply(this, args)
    }
    window.app = client
    startShowdownHalf(window, shared.tab(), clock)
    const page = new FakeWindow({ mark: true })
    startPageHalf(page, shared.tab(), clock.now)
    addonOf(page).join()
    client.receive(inRoom(JOIN))
    client.receive(inRoom(MOVE))
    expect(seen).toEqual([inRoom(JOIN), inRoom(MOVE)])
    expect(received).toHaveLength(2)
    expect(addonOf(page).battle()?.messages).toEqual([JOIN, MOVE])
  })
})

describe('the choice the add-on sends', () => {
  const playing = () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    return tabs
  }

  it('sends one choice per press', () => {
    const tabs = playing()
    const press = tabs.addon.choose('move 1|7')
    expect(tabs.sent.map(({ args }) => args)).toEqual([['/choose move 1|7', ROOM]])
    expect(tabs.addon.sent()).toEqual({ version: RELAY_VERSION, press })
    tabs.showdownStore.set(RELAY_KEYS.choice, tabs.shared.values.get(RELAY_KEYS.choice))
    expect(tabs.sent).toHaveLength(1)
  })

  it('sends the choice to the battle’s room through the client', () => {
    const tabs = playing()
    tabs.addon.choose('switch 2|7')
    expect(tabs.sent).toEqual([{ self: tabs.client, args: ['/choose switch 2|7', ROOM] }])
  })

  it('refuses a chat line or a forfeit as a choice', () => {
    const tabs = playing()
    tabs.addon.choose('hi')
    expect(tabs.addon.sent()?.refused).toBe('kind')
    tabs.addon.choose('/forfeit')
    expect(tabs.addon.sent()?.refused).toBe('kind')
    expect(tabs.sent).toEqual([])
  })

  it('takes no press twice after a reload of the Showdown tab', () => {
    const tabs = playing()
    tabs.addon.choose('move 1|7')
    tabs.showdownStore.close()
    tabs.clock.advance(1_000)
    const reloaded = new FakeWindow()
    const { client, sent } = fakeClient()
    reloaded.app = client
    const store = tabs.shared.tab()
    startShowdownHalf(reloaded, store, tabs.clock)
    client.receive(inRoom(JOIN))
    client.receive(inRoom(MOVE))
    store.set(RELAY_KEYS.choice, tabs.shared.values.get(RELAY_KEYS.choice))
    expect(sent).toEqual([])
    expect(tabs.addon.sent()?.refused).toBe('repeat')
  })

  it('sends the first press of a new join in the same Showdown tab', () => {
    const tabs = playing()
    tabs.addon.choose('move 1|7')
    tabs.addon.leave()
    const reloaded = new FakeWindow({ mark: true })
    startPageHalf(reloaded, tabs.shared.tab(), tabs.clock.now)
    const addon = addonOf(reloaded)
    addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    const press = addon.choose('move 1|7')
    expect(press).toBe(1)
    expect(tabs.sent.map(({ args }) => args)).toEqual([
      ['/choose move 1|7', ROOM],
      ['/choose move 1|7', ROOM],
    ])
    expect(addon.sent()).toEqual({ version: RELAY_VERSION, press })
  })
})

describe('two Showdown tabs of the same battle', () => {
  // Scene: the player opens the battle's address again in a new tab, or the phone's browser
  // restores a tab beside one that is still open; one press in the game must send one command.
  it('a second tab of the same battle sends nothing and writes nothing', () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(1_000)
    const second = anotherTab(tabs, 'second')
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    tabs.addon.choose('move 1|7')
    expect(tabs.sent).toEqual([])
    expect(second.sent.map(({ args }) => args)).toEqual([['/choose move 1|7', ROOM]])
    const stored = tabs.shared.values.get(RELAY_KEYS.battle)
    tabs.receive(inRoom(TURN))
    tabs.showdown.fire('pagehide')
    expect(tabs.shared.values.get(RELAY_KEYS.battle)).toBe(stored)
  })

  // Scene: the tab that held the battle reloads; its join takes the battle back.
  it('hands the battle to the tab that received the last join', () => {
    const tabs = liveTabs()
    const second = anotherTab(tabs, 'second')
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(1_000)
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    tabs.addon.choose('move 1|7')
    expect([tabs.sent.length, second.sent.length]).toEqual([1, 0])
    tabs.clock.advance(1_000)
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.choose('move 1|7')
    expect([tabs.sent.length, second.sent.length]).toEqual([1, 1])
  })

  // Scene: both tabs received their joins in the same millisecond.
  it('lets one tab of two send when both joined at once', () => {
    const tabs = liveTabs()
    const second = anotherTab(tabs, 'second')
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    tabs.addon.choose('move 1|7')
    expect(tabs.sent.length + second.sent.length).toBe(1)
  })
})

describe('Showdown tabs of two battles', () => {
  // Scene: the first battle's tab still shows its result; the player starts a second battle in
  // another tab and presses Join on our page.
  it('hands the next Join the battle that plays, not one that ended', () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(MOVE), inRoom('|\n|win|Alice'))
    const second = anotherTab(tabs, 'second')
    second.receive(inRoom(JOIN, OTHER), inRoom(MOVE, OTHER))
    tabs.addon.join()
    expect(tabs.addon.battle()?.room).toBe(OTHER)
    tabs.clock.advance(1_000)
    tabs.receive(inRoom(JOIN), inRoom('|\n|win|Alice'))
    second.receive(inRoom(TURN, OTHER))
    expect(tabs.addon.battle()).toMatchObject({ room: OTHER, messages: [JOIN, MOVE, TURN] })
  })

  // Scene: the battle ended or its tabs closed before our page read the end; an hour later the
  // player opens a new battle with no new press of Join.
  it.each([
    ['ended', inRoom('|\n|win|Alice')],
    ['closed', undefined],
  ])('lets no later battle out under the press of one that %s', (_, last) => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE), ...(last === undefined ? [] : [last]))
    tabs.showdown.fire('pagehide')
    tabs.showdownStore.close()
    tabs.clock.advance(60 * 60 * 1000)
    anotherTab(tabs, 'second').receive(inRoom(JOIN, OTHER), inRoom(MOVE, OTHER))
    expect(tabs.addon.battle()?.room).toBe(ROOM)
  })
})

describe('the Showdown tab', () => {
  it('says when the tab closed', () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    tabs.showdown.fire('pagehide')
    expect(tabs.addon.battle()?.state).toBe('closed')
  })

  it('plays on when the tab comes back from the browser’s cache', () => {
    const tabs = liveTabs()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.join()
    tabs.showdown.fire('pagehide', true)
    tabs.showdown.fire('pageshow', true)
    expect(tabs.addon.battle()?.state).toBe('playing')
    tabs.addon.choose('move 1|7')
    expect(tabs.sent).toHaveLength(1)
  })
})
