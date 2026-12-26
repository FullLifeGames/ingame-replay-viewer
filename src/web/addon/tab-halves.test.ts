import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { addonOf as pageOf, startPageHalf } from './page'
import { startRoomHalf } from './room-half'
import { startShowdownHalf } from './showdown'
import {
  addonOf,
  anotherTab,
  FakeClock,
  fakeClient,
  FakeWindow,
  inRoom,
  JOIN,
  MOVE,
  ROOM,
  sharedLocks,
  sharedStore,
  TURN,
} from './testing'

const GUEST = '|updateuser| Guest 3|0|101|{}'
const NAMED = '|updateuser| Bob|1|101|{}'
/** The join before the name is back: the watcher's battle, then the request alone. */
const RACED = [GUEST, inRoom(JOIN), NAMED, inRoom(MOVE)]
const LEFT = [inRoom('|deinit'), inRoom('|request|null')]
const AGAIN = [
  [`/leave ${ROOM}`, ''],
  [`/join ${ROOM}`, ''],
]
const ORDERS = ['the second tab’s half', 'the room’s half'] as const

/**
 * One Showdown tab with both halves, `first` hooked before the other: the second tab's on the
 * manager's store, with our page there, and the room's on the tab's own, with `frame` as its page.
 */
function oneTab(first: (typeof ORDERS)[number], rooms?: Record<string, object>) {
  const shared = sharedStore()
  const clock = new FakeClock()
  const locks = sharedLocks()
  const window = new FakeWindow()
  window.navigator = { locks: locks.tab() }
  const fake = fakeClient()
  if (rooms !== undefined) Object.assign(fake.client, { rooms })
  window.app = fake.client
  const startOwn = () => {
    startShowdownHalf(window, shared.tab(), clock, 'first')
  }
  if (first === ORDERS[0]) startOwn()
  const room = startRoomHalf(window, clock)
  if (first !== ORDERS[0]) startOwn()
  const page = new FakeWindow({ mark: true })
  startPageHalf(page, shared.tab(), clock.now)
  const receive = (...texts: string[]) => {
    for (const text of texts) fake.client.receive(text)
  }
  const sent = () => fake.sent.map(({ args }) => args)
  const frame = pageOf(room.store, clock.now)
  return { ...fake, shared, clock, locks, window, room, frame, tab: addonOf(page), receive, sent }
}

describe.each(ORDERS)('two halves in one tab, %s hooked first', (first) => {
  it('gives the client each message once and each half each message once', () => {
    const { tab, frame, receive, received } = oneTab(first)
    tab.join()
    frame.join()
    receive(inRoom(JOIN), inRoom(MOVE), inRoom(TURN))
    expect(received).toHaveLength(3)
    expect(tab.battle()?.messages).toEqual([JOIN, MOVE, TURN])
    expect(frame.battle()?.messages).toEqual([JOIN, MOVE, TURN])
  })

  it('writes nothing into a store whose page pressed nothing (ADR 0011)', () => {
    const { tab, frame, receive, shared, room } = oneTab(first)
    tab.join()
    receive(inRoom(JOIN), inRoom(MOVE))
    expect(room.store.get(RELAY_KEYS.battle)).toBeUndefined()
    expect(frame.battle()).toBeUndefined()
    tab.leave()
    frame.join()
    receive(inRoom(TURN))
    expect(shared.values.size).toBe(0)
    expect(frame.battle()?.messages).toEqual([JOIN, MOVE, TURN])
  })

  it('sends one choice for a pick in the frame and one for a pick in the second tab', () => {
    const { tab, frame, receive, sent } = oneTab(first)
    tab.join()
    frame.join()
    receive(inRoom(JOIN), inRoom(MOVE))
    const press = frame.choose('move 1|7')
    expect(sent()).toEqual([['/choose move 1|7', ROOM]])
    expect(frame.sent()).toEqual({ version: RELAY_VERSION, press })
    expect(tab.sent()).toBeUndefined()
    tab.choose('switch 2|7')
    expect(sent()).toEqual([
      ['/choose move 1|7', ROOM],
      ['/choose switch 2|7', ROOM],
    ])
  })

  // Scene: the player pressed both "Join my battle" on the second tab and the button in the room.
  it('sends one leave and one join when both stores hold a press', () => {
    const { tab, frame, receive, sent, room } = oneTab(first)
    tab.join()
    frame.join()
    receive(...RACED)
    expect(sent()).toEqual(AGAIN)
    receive(...LEFT)
    expect(room.followed()?.room).toBe(ROOM)
    receive(inRoom(JOIN), inRoom(MOVE))
    expect(sent()).toEqual(AGAIN)
    expect(tab.battle()?.messages).toEqual([JOIN, MOVE])
    expect(frame.battle()?.messages).toEqual([JOIN, MOVE])
  })

  it.each(['tab', 'frame'] as const)(
    'keeps the battle in both halves when the %s alone pressed and they join again',
    (pressed) => {
      const tabs = oneTab(first)
      tabs[pressed].join()
      tabs.receive(...RACED, ...LEFT)
      expect(tabs.room.followed()).toEqual({ room: ROOM, turn: 0, ended: false, late: true })
      tabs.receive(inRoom(JOIN), inRoom(MOVE))
      expect(tabs.room.followed()).toEqual({ room: ROOM, turn: 1, ended: false, late: false })
      expect(tabs.sent()).toEqual(AGAIN)
      expect(tabs[pressed].battle()?.messages).toEqual([JOIN, MOVE])
    },
  )

  // Scene: the client joined before the add-on hooked it; the player presses in one place, then in
  // the other while the join is under way.
  it('asks no second join for a press that comes while the first is under way', () => {
    const { tab, frame, receive, sent } = oneTab(first, { [ROOM]: { request: {} } })
    tab.join()
    expect(sent()).toEqual(AGAIN)
    frame.join()
    expect(sent()).toEqual(AGAIN)
    receive(...LEFT, inRoom(JOIN), inRoom(MOVE))
    expect(frame.battle()?.messages).toEqual([JOIN, MOVE])
    expect(tab.battle()?.messages).toEqual([JOIN, MOVE])
  })

  it('asks again, once, after a later join as a guest', () => {
    const { tab, frame, receive, sent } = oneTab(first)
    tab.join()
    frame.join()
    receive(...RACED, ...LEFT, inRoom(JOIN), inRoom(MOVE))
    // The connection drops; the client comes back as a guest and joins before it has its name.
    receive(...RACED)
    expect(sent()).toEqual([...AGAIN, ...AGAIN])
    receive(...LEFT, inRoom(JOIN), inRoom(MOVE))
    expect(sent()).toEqual([...AGAIN, ...AGAIN])
    expect(frame.battle()?.messages).toEqual([JOIN, MOVE])
  })

  it('asks no second join when the server refused the first', () => {
    const { tab, frame, receive, sent, room } = oneTab(first)
    tab.join()
    frame.join()
    receive(...RACED, ...LEFT, inRoom('|noinit|joinfailed|No.'))
    receive(inRoom(TURN))
    expect(sent()).toEqual(AGAIN)
    expect(room.followed()).toBeUndefined()
  })

  it('answers each pick once and sends nothing after the player left the battle', () => {
    const { tab, frame, receive, sent } = oneTab(first)
    tab.join()
    frame.join()
    receive(inRoom(JOIN), inRoom(MOVE), ...LEFT)
    tab.choose('move 1|7')
    frame.choose('move 1|7')
    expect(sent()).toEqual([])
    expect(tab.sent()?.refused).toBe('no-battle')
    expect(frame.sent()?.refused).toBe('no-battle')
  })

  it('sends neither pick while the client is offline', () => {
    const { tab, frame, receive, sent, client } = oneTab(first)
    tab.join()
    frame.join()
    receive(inRoom(JOIN), inRoom(MOVE))
    Object.assign(client, { isDisconnected: true })
    tab.choose('move 1|7')
    frame.choose('move 1|7')
    expect(sent()).toEqual([])
    expect([tab.sent()?.refused, frame.sent()?.refused]).toEqual(['offline', 'offline'])
  })

  // Scene: the battle is open in a second Showdown tab too, which joined last and so holds the
  // manager's claim and writes for the second tab of our page.
  it('plays the frame’s pick while another tab holds the manager’s claim', async () => {
    const tabs = oneTab(first)
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(1_000)
    const other = anotherTab(tabs, 'other', { locks: tabs.locks.tab() })
    other.receive(inRoom(JOIN), inRoom(MOVE))
    await Promise.resolve()
    tabs.tab.join()
    tabs.frame.join()
    tabs.frame.choose('move 1|7')
    expect(tabs.sent()).toEqual([['/choose move 1|7', ROOM]])
    tabs.tab.choose('move 1|7')
    expect([tabs.sent().length, other.sent.length]).toEqual([1, 1])
    expect(new Set(tabs.locks.held()).size).toBe(3)
  })
})
