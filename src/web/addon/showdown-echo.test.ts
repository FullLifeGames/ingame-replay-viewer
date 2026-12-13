import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { startPageHalf } from './page'
import { startShowdownHalf } from './showdown'
import {
  addonOf,
  FakeClock,
  fakeClient,
  FakeWindow,
  inRoom,
  JOIN,
  MOVE,
  sharedStore,
  TURN,
} from './testing'

/** A Showdown tab and our page on a script manager that reports a tab's own writes as remote. */
function echoingTabs() {
  const shared = sharedStore()
  const clock = new FakeClock()
  const window = new FakeWindow()
  const { client } = fakeClient()
  window.app = client
  const store = shared.tab()
  let writes = 0
  const echoing = {
    ...store,
    set: (key: string, value: unknown) => {
      if (key === RELAY_KEYS.battle) writes += 1
      store.set(key, value)
    },
    listen: (key: string, listener: (value: unknown, remote: boolean) => void) => {
      store.listen(key, (value) => {
        listener(value, true)
      })
    },
  }
  startShowdownHalf(window, echoing, clock, 'first')
  const page = new FakeWindow({ mark: true })
  startPageHalf(page, shared.tab(), clock.now)
  return { client, clock, pageStore: shared.tab(), addon: addonOf(page), writes: () => writes }
}

describe('a script manager that reports a tab’s own writes as remote', () => {
  it('gets each value of the battle once', () => {
    const { client, addon, writes } = echoingTabs()
    addon.join()
    const before = writes()
    client.receive(inRoom(JOIN))
    client.receive(inRoom(MOVE))
    client.receive(inRoom(TURN))
    // The join waits for the player's first request, so the tab writes twice.
    expect(writes() - before).toBe(2)
    expect(addon.battle()?.messages).toEqual([JOIN, MOVE, TURN])
  })

  // Scene: the press comes alone, while the store still holds the battle of the press before.
  it('gets the same battle again under a new press', () => {
    const { client, clock, pageStore, addon } = echoingTabs()
    addon.join()
    client.receive(inRoom(JOIN))
    client.receive(inRoom(MOVE))
    clock.advance(1_000)
    pageStore.set(RELAY_KEYS.wanted, { version: RELAY_VERSION, at: clock.now() })
    expect(addon.battle()?.messages).toEqual([JOIN, MOVE])
    expect(addon.battle()?.claim?.press).toBe(clock.now())
  })
})
