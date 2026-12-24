import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, WANTED_FOR } from '../../live/relay'
import { startPageHalf } from './page'
import { startShowdownHalf } from './showdown'
import {
  addonOf,
  anotherTab,
  FakeClock,
  FakeWindow,
  inRoom,
  JOIN,
  liveTabs,
  MOVE,
  ROOM,
  sharedStore,
  TURN,
} from './testing'

/** Far past what a change of the writing tab takes; a loop stops here, so a red run ends. */
const CAP = 50

/**
 * Our page and two Showdown tabs of one battle: `stays` joined first, `leaves` joined last and
 * holds the claim. `writes` counts the writes of the two tabs by key.
 */
function twoTabs() {
  const page = liveTabs()
  const writes: string[] = []
  const written = (key: string) => writes.filter((each) => each === key).length
  const open = (name: string) => {
    const tab = anotherTab(page, name)
    const set = tab.store.set.bind(tab.store)
    tab.store.set = (key, value) => {
      if (key === RELAY_KEYS.battle && written(key) >= CAP) return
      writes.push(key)
      set(key, value)
    }
    tab.receive(inRoom(JOIN), inRoom(MOVE))
    page.clock.advance(1_000)
    return tab
  }
  const stays = open('staying tab')
  const leaves = open('leaving tab')
  page.addon.join()
  writes.length = 0
  const { addon, clock } = page
  return { addon, clock, values: page.shared.values, stays, leaves, writes, written }
}

// Scene: the player has the battle open in two Showdown tabs and leaves the room in the one that
// joined last.
describe('a Showdown tab that leaves the battle another tab plays', () => {
  it('writes that it left once, and the other tab takes the battle', () => {
    const { addon, stays, leaves, written } = twoTabs()
    leaves.receive(inRoom('|deinit'))
    expect(written(RELAY_KEYS.battle)).toBe(2)
    expect(addon.battle()).toMatchObject({
      room: ROOM,
      state: 'playing',
      claim: { tab: 'staying tab' },
    })
    stays.receive(inRoom(TURN))
    expect(written(RELAY_KEYS.battle)).toBe(3)
    expect(addon.battle()?.messages).toEqual([JOIN, MOVE, TURN])
  })

  it('leaves the next press and its answer to the tab that plays', () => {
    const { addon, values, stays, leaves, written } = twoTabs()
    leaves.receive(inRoom('|deinit'))
    addon.choose('move 1|7')
    expect([stays.sent.length, leaves.sent.length]).toEqual([1, 0])
    expect(written(RELAY_KEYS.sent)).toBe(1)
    expect(values.get(RELAY_KEYS.sent)).not.toHaveProperty('refused')
  })

  it('answers no battle once the other tab has left it too', () => {
    const { addon, values, stays, leaves, written } = twoTabs()
    leaves.receive(inRoom('|deinit'))
    stays.receive(inRoom('|deinit'))
    addon.choose('move 1|7')
    expect([stays.sent.length, leaves.sent.length]).toEqual([0, 0])
    expect(written(RELAY_KEYS.sent)).toBe(1)
    expect(values.get(RELAY_KEYS.sent)).toMatchObject({ refused: 'no-battle' })
  })
})

type Tabs = ReturnType<typeof twoTabs>
type Tab = Tabs['stays']
const leave = (tab: Tab) => {
  tab.receive(inRoom('|deinit'))
}
const close = (tab: Tab) => {
  tab.window.fire('pagehide')
  tab.store.close()
}

// Scene: the player presses in the game once no tab plays the battle, with a tab that left it still
// open. `stays` joined first, `leaves` joined last.
describe('a press once no Showdown tab plays the battle', () => {
  it.each<[string, (tabs: Tabs) => void]>([
    [
      'the tab that took over has closed',
      ({ stays, leaves }) => {
        leave(leaves)
        close(stays)
      },
    ],
    [
      'the tab that took over has left and closed',
      ({ stays, leaves }) => {
        leave(leaves)
        leave(stays)
        close(stays)
      },
    ],
    [
      'the tab that joined first has left, and the writing one has left and closed',
      ({ stays, leaves }) => {
        leave(stays)
        leave(leaves)
        close(leaves)
      },
    ],
    [
      'the tab that joined first left first, and both are open',
      ({ stays, leaves }) => {
        leave(stays)
        leave(leaves)
      },
    ],
  ])('gets one answer of no battle when %s', (_, scene) => {
    const tabs = twoTabs()
    scene(tabs)
    tabs.addon.choose('move 1|7')
    expect([tabs.stays.sent.length, tabs.leaves.sent.length]).toEqual([0, 0])
    expect(tabs.written(RELAY_KEYS.sent)).toBe(1)
    expect(tabs.values.get(RELAY_KEYS.sent)).toMatchObject({ refused: 'no-battle' })
  })
})

/** The player opens the battle's room again in `tab`: the join with the log, then the request. */
const open = (tab: Tab) => {
  tab.receive(inRoom(`${JOIN}\n${TURN}`), inRoom(MOVE))
}

// Scene: the player closes the battle's room in Showdown and opens it again in the same tab.
describe('a Showdown tab that left its battle and opens it again', () => {
  it('writes it again and sends the next pick once', () => {
    const tabs = twoTabs()
    close(tabs.stays)
    tabs.clock.advance(1_000)
    leave(tabs.leaves)
    tabs.addon.choose('move 1|7')
    expect(tabs.values.get(RELAY_KEYS.sent)).toMatchObject({ refused: 'no-battle' })
    tabs.clock.advance(1_000)
    open(tabs.leaves)
    expect(tabs.addon.battle()).toMatchObject({ state: 'playing', claim: { tab: 'leaving tab' } })
    expect(tabs.addon.battle()?.messages).toEqual([`${JOIN}\n${TURN}`, MOVE])
    // The pick from between the leave and the return goes out no more.
    expect(tabs.leaves.sent).toEqual([])
    expect(tabs.written(RELAY_KEYS.sent)).toBe(1)
    tabs.addon.choose('move 1|7')
    expect([tabs.stays.sent.length, tabs.leaves.sent.length]).toEqual([0, 1])
  })

  // The press was two hours old: it holds for the battle it took, the one the store holds.
  it('writes it again under its press past two hours', () => {
    const tabs = twoTabs()
    close(tabs.stays)
    leave(tabs.leaves)
    tabs.clock.advance(3 * WANTED_FOR)
    open(tabs.leaves)
    expect(tabs.addon.battle()).toMatchObject({ state: 'playing', claim: { tab: 'leaving tab' } })
  })

  // A second tab took the battle over meanwhile: the later join writes, and no tab writes on.
  it('takes the battle from the tab that took over', () => {
    const tabs = twoTabs()
    leave(tabs.leaves)
    tabs.stays.receive(inRoom(TURN))
    tabs.clock.advance(1_000)
    const before = tabs.written(RELAY_KEYS.battle)
    open(tabs.leaves)
    expect(tabs.addon.battle()).toMatchObject({ claim: { tab: 'leaving tab' } })
    expect(tabs.written(RELAY_KEYS.battle)).toBe(before + 2)
    tabs.stays.receive(inRoom(TURN))
    expect(tabs.written(RELAY_KEYS.battle)).toBe(before + 2)
    tabs.addon.choose('move 1|7')
    expect([tabs.stays.sent.length, tabs.leaves.sent.length]).toEqual([0, 1])
  })

  // The battle ended, so our page let it go: opening it again starts nothing in the game.
  it('writes nothing of a battle that ended and the page let go', () => {
    const tabs = twoTabs()
    tabs.leaves.receive(inRoom('|\n|win|Alice'))
    tabs.addon.leave()
    close(tabs.stays)
    leave(tabs.leaves)
    tabs.writes.length = 0
    tabs.clock.advance(1_000)
    tabs.leaves.receive(inRoom(`${JOIN}\n|win|Alice`))
    expect(tabs.addon.battle()).toBeUndefined()
    expect(tabs.writes).toEqual([])
  })
})

// Scene: the client changed, or did not load, in both Showdown tabs.
describe('two Showdown tabs on which the add-on finds no client', () => {
  it('write the battle once each at one press', () => {
    const shared = sharedStore()
    const clock = new FakeClock()
    let writes = 0
    for (const name of ['one tab', 'other tab']) {
      const store = shared.tab()
      const set = store.set.bind(store)
      store.set = (key, value) => {
        if (writes >= CAP) return
        writes += 1
        set(key, value)
      }
      startShowdownHalf(new FakeWindow(), store, clock, name)
    }
    const page = new FakeWindow({ mark: true })
    startPageHalf(page, shared.tab(), clock.now)
    clock.advance(10_000)
    addonOf(page).join()
    expect(writes).toBe(2)
    expect(addonOf(page).battle()).toMatchObject({ state: 'unknown-client' })
  })
})
