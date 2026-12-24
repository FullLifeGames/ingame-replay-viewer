import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { startRoomHalf } from './room-half'
import { battle, playing, tab } from './room-view-testing'
import { FakeClock, fakeClient, FakeWindow, inRoom, JOIN, MOVE, OTHER, ROOM } from './testing'

// Scene: the page still asks for the game file, so it has pressed nothing, and the player's next
// battle starts. A join from that frame would take the next battle into this room.
describe('a second battle before the page joined', () => {
  it('takes the first room’s frame down and offers the game in the second room', () => {
    const { frame, page, follow, see, store } = playing()
    follow(battle(9, { ended: true }))
    follow(battle(0, { room: OTHER }))
    expect(frame.gone).toBe(true)
    expect(page.quiet).toBe(false)
    see(OTHER)
    expect(page.button?.text).toBe('Play in Black 2')
    expect(store.get(RELAY_KEYS.wanted)).toBeUndefined()
  })

  // At the battle's end the page takes its press back, while the game still plays the last turn.
  it('leaves a frame whose page joined once, also after its leave', () => {
    const { frame, follow, store } = playing()
    store.set(RELAY_KEYS.wanted, { version: RELAY_VERSION, at: 1 })
    follow(battle(9, { ended: true }))
    store.remove(RELAY_KEYS.wanted)
    follow(battle(0, { room: OTHER }))
    expect(frame.gone).toBe(false)
  })

  it('takes down the frame of the press alone, on the add-on’s own half', () => {
    const window = new FakeWindow()
    const fake = fakeClient()
    window.app = fake.client
    const half = startRoomHalf(window, new FakeClock())
    const { frames, see, press } = tab(undefined, half)
    fake.client.receive(inRoom(JOIN))
    fake.client.receive(inRoom(MOVE))
    see(ROOM)
    press()
    fake.client.receive(inRoom('|\n|win|Alice'))
    fake.client.receive(inRoom(JOIN, OTHER))
    fake.client.receive(inRoom(MOVE, OTHER))
    expect(half.followed()?.room).toBe(OTHER)
    expect(frames[0]?.gone).toBe(true)
  })
})
