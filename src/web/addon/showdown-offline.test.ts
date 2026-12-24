import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { isOffline } from './client'
import { inRoom, JOIN, liveTabs, MOVE, ROOM, TURN } from './testing'

const SENT = ['/choose move 1|7', ROOM]

/** Each client's own word that its connection is gone, and that it is back. */
const SHAPES: readonly [string, object, object][] = [
  ['old client by its flag', { isDisconnected: true }, { isDisconnected: false }],
  [
    'old client by its socket',
    { isDisconnected: false, socket: { readyState: 3 } },
    { isDisconnected: false, socket: { readyState: 1 } },
  ],
  ['new client by its flag', { isOffline: true }, { isOffline: false }],
  [
    'new client by its connection, while it connects again',
    { isOffline: false, connection: { connected: false } },
    { isOffline: false, connection: { connected: true } },
  ],
]

describe('a pick while the Showdown tab is offline', () => {
  // Scene: the Showdown tab lost its connection, and the player picks in the game. The client would
  // queue the command and send it later or never, so the add-on sends none and says why.
  it.each(SHAPES)('sends nothing with the %s, and the next pick once online', (_, off, on) => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    Object.assign(tabs.client, off)
    const press = tabs.addon.choose('move 1|7')
    expect(tabs.sent).toEqual([])
    expect(tabs.addon.sent()).toEqual({ version: RELAY_VERSION, press, refused: 'offline' })
    Object.assign(tabs.client, on)
    const next = tabs.addon.choose('move 1|7')
    expect(tabs.sent.map(({ args }) => args)).toEqual([SENT])
    expect(tabs.addon.sent()).toEqual({ version: RELAY_VERSION, press: next })
  })

  it('leaves the press untaken', () => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    Object.assign(tabs.client, { isDisconnected: true })
    tabs.addon.choose('move 1|7')
    expect(tabs.sent).toEqual([])
    Object.assign(tabs.client, { isDisconnected: false })
    tabs.showdownStore.set(RELAY_KEYS.choice, tabs.shared.values.get(RELAY_KEYS.choice))
    expect(tabs.sent.map(({ args }) => args)).toEqual([SENT])
  })

  // Scene: the foe's turn came in before the connection went, so the pick is late in any case.
  it('says late, not offline, for a pick of a turn that is over', () => {
    const tabs = liveTabs()
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE), inRoom(TURN))
    Object.assign(tabs.client, { isDisconnected: true })
    tabs.addon.choose('move 1|6')
    expect(tabs.addon.sent()?.refused).toBe('late')
  })

  it('counts a client without these fields as online', () => {
    for (const client of [
      undefined,
      {},
      { socket: null },
      { socket: {} },
      { connection: null },
      { connection: { connected: true } },
    ]) {
      expect(isOffline(client), JSON.stringify(client)).toBe(false)
    }
  })
})
