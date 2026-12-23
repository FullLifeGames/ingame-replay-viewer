import { describe, expect, it } from 'vitest'

import { RELAY_KEYS } from '../../live/relay'
import { anotherTab, inRoom, JOIN, liveTabs, MOVE, ROOM, TURN } from './testing'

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
  return { addon: page.addon, values: page.shared.values, stays, leaves, written }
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
