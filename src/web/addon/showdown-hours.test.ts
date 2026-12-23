import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { anotherTab, inRoom, JOIN, liveTabs, MOVE, OTHER, ROOM } from './testing'

const MINUTE = 60 * 1000
/** A press of Join my battle that took no battle lapses after two hours. */
const PAST = 121 * MINUTE

describe('a press of Join my battle, two hours later', () => {
  // Scene: a long battle: the player pressed Join at its start and picks two hours later.
  it('still holds for the battle it took', () => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(PAST)
    const press = tabs.addon.choose('move 1|7')
    expect(tabs.sent.map(({ args }) => args)).toEqual([['/choose move 1|7', ROOM]])
    expect(tabs.addon.sent()).toEqual({ version: RELAY_VERSION, press })
    tabs.receive(inRoom('|\n|win|Alice'))
    expect(tabs.addon.battle()?.messages).toHaveLength(3)
  })

  // Scene: the player reloads the Showdown tab in that same battle.
  it('holds for a reloaded tab of that battle, and for no other battle', () => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.showdown.fire('pagehide')
    tabs.showdownStore.close()
    tabs.clock.advance(PAST)
    anotherTab(tabs, 'other').receive(inRoom(JOIN, OTHER), inRoom(MOVE, OTHER))
    expect(tabs.addon.battle()).toMatchObject({ room: ROOM, state: 'closed' })
    const reloaded = anotherTab(tabs, 'reloaded')
    reloaded.receive(inRoom(JOIN), inRoom(MOVE))
    expect(tabs.addon.battle()).toMatchObject({ state: 'playing', claim: { tab: 'reloaded' } })
    tabs.addon.choose('move 1|7')
    expect(reloaded.sent).toHaveLength(1)
  })

  // Scene: the player pressed Join, played nothing, and starts a battle after two hours.
  it('lets no battle out when it took none', () => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.clock.advance(PAST)
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.addon.choose('move 1|7')
    expect(tabs.shared.values.has(RELAY_KEYS.battle)).toBe(false)
    expect(tabs.addon.sent()).toBeUndefined()
    expect(tabs.sent).toEqual([])
    tabs.addon.join()
    expect(tabs.addon.battle()).toMatchObject({ room: ROOM, state: 'playing' })
  })
})
