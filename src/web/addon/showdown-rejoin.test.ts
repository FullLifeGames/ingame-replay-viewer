import { describe, expect, it } from 'vitest'

import { RELAY_VERSION } from '../../live/relay'
import { startShowdownHalf } from './showdown'
import { fakeClient, FakeWindow, inRoom, JOIN, liveTabs, MOVE, OTHER, ROOM, TURN } from './testing'

const GUEST = '|updateuser| Guest 3|0|101|{"blockChallenges":false}'
const NAMED = '|updateuser| Bob|1|101|{"blockChallenges":false}'
/** The battle as a watcher gets it: the player's own Pokémon in percent, not in points. */
const WATCHED_JOIN = JOIN.replace('Dragonite, M|300/300', 'Dragonite, M|100/100')
/** A reloaded tab whose join beat its name: the watcher's battle, then the request alone. */
const RACED = [
  GUEST,
  '|challstr|4|abc',
  inRoom(WATCHED_JOIN),
  NAMED,
  inRoom('|j|☆Bob'),
  inRoom(MOVE),
]
const AGAIN = [
  [`/leave ${ROOM}`, ''],
  [`/join ${ROOM}`, ''],
]

/** Each client's own word on its user, as the add-on finds it: a guest's. */
const GUEST_USER = {
  app: { get: (key: string) => (key === 'named' ? false : undefined) },
  PS: { named: false },
}

/** Our page and a Showdown tab whose client is `app` (old) or `PS` (new), on one store; with
 * `guest`, the client says its user is a guest already when the add-on finds it, and `rooms` are
 * the client's rooms then. */
function tabsWith(object: 'app' | 'PS', guest = false, rooms?: Record<string, object>) {
  const tabs = liveTabs()
  const window = new FakeWindow()
  const fake = fakeClient()
  if (guest) Object.assign(fake.client, { user: GUEST_USER[object] })
  if (rooms !== undefined) Object.assign(fake.client, { rooms })
  window[object] = fake.client
  startShowdownHalf(window, tabs.shared.tab(), tabs.clock, 'reloaded')
  const receive = (...texts: string[]) => {
    for (const text of texts) fake.client.receive(text)
  }
  const sent = () => fake.sent.map(({ args }) => args)
  return { addon: tabs.addon, receive, sent, tabs }
}

// Scene: the player reloads their Showdown tab during live play. The client joins the battle
// before its name is back and gets the watcher's battle; the add-on keeps that from our page and
// has the client leave and join the battle again, which brings the player's own.
describe.each(['app', 'PS'] as const)('the Showdown tab with %s', (object) => {
  it('sends the leave and the join once and hands out the player’s battle alone', () => {
    const tabs = tabsWith(object)
    tabs.addon.join()
    tabs.receive(...RACED)
    expect(tabs.addon.battle()).toBeUndefined()
    expect(tabs.sent()).toEqual(AGAIN)
    tabs.receive(inRoom(MOVE), inRoom('|deinit'), inRoom('|request|null'))
    expect(tabs.addon.battle()).toBeUndefined()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    expect(tabs.addon.battle()).toMatchObject({ room: ROOM, messages: [JOIN, MOVE] })
    tabs.receive(inRoom(TURN))
    expect(tabs.sent()).toEqual(AGAIN)
  })

  it('sends nothing for a join made after the name', () => {
    const tabs = tabsWith(object)
    tabs.addon.join()
    tabs.receive(GUEST, NAMED, inRoom(JOIN), inRoom(MOVE))
    expect(tabs.sent()).toEqual([])
    expect(tabs.addon.battle()).toMatchObject({ messages: [JOIN, MOVE] })
  })

  // Scene: the player reloads the Showdown tab at a menu of the game. The client joins the battle
  // before the add-on hooks it, so the reloaded tab hears the request without its join, while the
  // battle in the store carries the old tab's claim. The page's next pick must still go out.
  it('joins again when it missed the join, and sends the page’s pick', () => {
    const tabs = tabsWith(object)
    tabs.addon.join()
    tabs.tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.tabs.showdownStore.close()
    tabs.tabs.clock.advance(1_000)
    tabs.receive(NAMED, inRoom('|j|☆Bob'), inRoom(MOVE))
    expect(tabs.sent()).toEqual(AGAIN)
    tabs.receive(inRoom('|deinit'), inRoom('|request|null'), inRoom(JOIN), inRoom(MOVE))
    expect(tabs.addon.battle()?.claim?.tab).toBe('reloaded')
    const press = tabs.addon.choose('move 1|7')
    expect(tabs.sent()).toEqual([...AGAIN, ['/choose move 1|7', ROOM]])
    expect(tabs.addon.sent()).toEqual({ version: RELAY_VERSION, press })
  })

  // Scene: the reloaded client heard its battle's join and the player's request before the add-on
  // hooked it (the new client loads its scripts long after its socket opened). The add-on hears
  // nothing of the battle, but the client holds the open request in the battle's room.
  it('joins again when the client holds a request before the add-on finds it', () => {
    const rooms = { '': {}, lobby: { request: { rqid: 3 } }, [ROOM]: { request: { rqid: 7 } } }
    const tabs = tabsWith(object, false, rooms)
    expect(tabs.sent()).toEqual([])
    tabs.addon.join()
    expect(tabs.sent()).toEqual(AGAIN)
    tabs.receive(NAMED, inRoom('|deinit'), inRoom('|request|null'), inRoom(JOIN), inRoom(MOVE))
    expect(tabs.addon.battle()?.claim?.tab).toBe('reloaded')
    const press = tabs.addon.choose('move 1|7')
    expect(tabs.sent()).toEqual([...AGAIN, ['/choose move 1|7', ROOM]])
    expect(tabs.addon.sent()).toEqual({ version: RELAY_VERSION, press })
  })

  // Scene: the player only watches a battle in the reloaded tab: its room holds no request.
  it('asks for nothing when the client’s battle holds no request', () => {
    const tabs = tabsWith(object, false, { [ROOM]: { request: null }, [OTHER]: {} })
    tabs.addon.join()
    expect(tabs.sent()).toEqual([])
  })

  // Scene: the player's first battle took the press and ended. A second battle of theirs shows in
  // the tab without its join. The press counts for one battle, so the tab sends nothing until the
  // player presses Join my battle again.
  it('sends no leave or join for a second battle under the press the first battle took', () => {
    const tabs = tabsWith(object)
    tabs.addon.join()
    tabs.receive(NAMED, inRoom(JOIN), inRoom(MOVE), inRoom('|\n|win|Alice'))
    tabs.receive(inRoom(MOVE, OTHER))
    expect(tabs.sent()).toEqual([])
    tabs.tabs.clock.advance(1_000)
    tabs.addon.join()
    expect(tabs.sent()).toEqual([
      [`/leave ${OTHER}`, ''],
      [`/join ${OTHER}`, ''],
    ])
  })

  // Scene: the tab missed its battle's join and no press counted while the player played that
  // battle to its end in Showdown. The press for the next battle sends nothing for the ended one,
  // and the next battle's join reaches the page.
  it('sends nothing for a battle that ended before the press', () => {
    const tabs = tabsWith(object)
    tabs.receive(NAMED, inRoom(MOVE), inRoom(TURN), inRoom('|\n|win|Alice'))
    tabs.addon.join()
    expect(tabs.sent()).toEqual([])
    tabs.receive(inRoom(JOIN, OTHER), inRoom(MOVE, OTHER))
    expect(tabs.addon.battle()).toMatchObject({ room: OTHER, messages: [JOIN, MOVE] })
  })

  // Scene: the tab joined as a guest while live play waits for its press; the press lets it out.
  it('sends the leave and the join only once a press of Join my battle counts', () => {
    const tabs = tabsWith(object)
    tabs.receive(...RACED)
    expect(tabs.sent()).toEqual([])
    tabs.addon.join()
    expect(tabs.sent()).toEqual(AGAIN)
    expect(tabs.addon.battle()).toBeUndefined()
  })

  // Scene: under load the client's first message, the guest's |updateuser|, comes before the
  // add-on finds the client; the client's own user still says guest.
  it('takes the guest from the client when it missed the server’s word', () => {
    const tabs = tabsWith(object, true)
    tabs.addon.join()
    tabs.receive(...RACED.slice(1))
    expect(tabs.addon.battle()).toBeUndefined()
    expect(tabs.sent()).toEqual(AGAIN)
  })

  it('asks for nothing when the client says nothing of its user and no name line came', () => {
    const tabs = tabsWith(object)
    tabs.addon.join()
    tabs.receive(...RACED.slice(1))
    expect(tabs.sent()).toEqual([])
  })
})
