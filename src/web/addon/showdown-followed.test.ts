import { describe, expect, it, vi } from 'vitest'

import { startShowdownHalf } from './showdown'
import {
  FakeClock,
  fakeClient,
  FakeWindow,
  inRoom,
  JOIN,
  MOVE,
  OTHER,
  ROOM,
  sharedStore,
  TURN,
} from './testing'

/** The join at Team Preview, before the first turn, and the message that starts it. */
const PREVIEW = JOIN.split('\n').slice(0, -4).join('\n')
const FIRST_TURN = JOIN.split('\n').slice(-4).join('\n')

/** A Showdown tab with no press anywhere, and what its half tells. */
function tab(rooms?: Record<string, object>) {
  const window = new FakeWindow()
  const fake = fakeClient()
  if (rooms !== undefined) Object.assign(fake.client, { rooms })
  window.app = fake.client
  const store = sharedStore().tab()
  const set = vi.spyOn(store, 'set')
  const half = startShowdownHalf(window, store, new FakeClock())
  const told = vi.fn()
  half.onFollowed(told)
  const receive = (...texts: string[]) => {
    for (const text of texts) fake.client.receive(text)
  }
  return { ...fake, half, told, receive, set }
}

// Scene: the add-on's button belongs over the battle the player plays, before any press.
describe('the battle the Showdown half tells', () => {
  it('is told once the server asks the player, and tells each turn from the first', () => {
    const { half, told, receive, set } = tab()
    receive(inRoom(PREVIEW))
    expect(half.followed()).toBeUndefined()
    receive(inRoom(MOVE))
    expect(half.followed()).toEqual({ room: ROOM, turn: 0, ended: false, late: false })
    receive(inRoom(FIRST_TURN), inRoom(TURN))
    expect(told.mock.calls).toEqual([
      [{ room: ROOM, turn: 0, ended: false, late: false }],
      [{ room: ROOM, turn: 1, ended: false, late: false }],
      [{ room: ROOM, turn: 2, ended: false, late: false }],
    ])
    // Telling the room writes nothing: no press stands (ADR 0011).
    expect(set).not.toHaveBeenCalled()
  })

  // Scene: a tab that comes late gets the whole log in one message.
  it('tells the last turn of a log that holds several', () => {
    const { half, receive } = tab()
    receive(inRoom(`${JOIN}\n${TURN}`), inRoom(MOVE))
    expect(half.followed()?.turn).toBe(2)
    receive(inRoom('|\n|-weather|Sandstorm|[upkeep]'))
    expect(half.followed()?.turn).toBe(2)
  })

  it('is never one the player only watches', () => {
    const { half, told, receive } = tab()
    receive(inRoom(JOIN), inRoom(TURN), inRoom('|\n|win|Alice'))
    expect(half.followed()).toBeUndefined()
    expect(told).not.toHaveBeenCalled()
  })

  it('says its end, and nothing once the player left the room', () => {
    const { half, told, receive } = tab()
    receive(inRoom(JOIN), inRoom(MOVE), inRoom('|\n|win|Alice'))
    expect(half.followed()).toEqual({ room: ROOM, turn: 1, ended: true, late: false })
    receive(inRoom('|deinit'))
    expect(half.followed()).toBeUndefined()
    expect(told).toHaveBeenLastCalledWith(undefined)
  })

  it('moves to the player’s next battle once the first ended', () => {
    const { half, receive } = tab()
    receive(inRoom(JOIN), inRoom(MOVE), inRoom('|\n|win|Alice'))
    receive(inRoom(PREVIEW, OTHER), inRoom(MOVE, OTHER))
    expect(half.followed()).toEqual({ room: OTHER, turn: 0, ended: false, late: false })
  })

  // Scene: the client joined before the add-on hooked it; the log is not there yet.
  it('is there at the start for a battle whose join the tab never heard', () => {
    const { half } = tab({ [ROOM]: { request: {} } })
    expect(half.followed()).toEqual({ room: ROOM, turn: 0, ended: false, late: true })
  })

  // Scene: the player reloads Showdown's page at turn 2 and plays on.
  it('says that the tab came late, to the battle’s end', () => {
    const { half, receive } = tab()
    receive(inRoom(`${JOIN}\n${TURN}`), inRoom(MOVE))
    expect(half.followed()).toMatchObject({ turn: 2, late: true })
    receive(inRoom(TURN.replace('|turn|2', '|turn|3')))
    expect(half.followed()).toMatchObject({ turn: 3, late: true })
  })

  it('says it too of a tab that joined as a guest, whose log it dropped', () => {
    const { half, receive } = tab()
    receive('|updateuser| Guest 3|0|101|{}', inRoom(JOIN), inRoom(MOVE))
    expect(half.followed()).toMatchObject({ turn: 0, late: true })
  })

  // Scene: the connection drops at turn 2, and the client joins the battle again.
  it('does not call a tab late that was there from the start', () => {
    const { half, receive } = tab()
    receive(inRoom(JOIN), inRoom(MOVE), inRoom(TURN))
    receive(inRoom(`${JOIN}\n${TURN}`), inRoom(MOVE))
    expect(half.followed()).toMatchObject({ turn: 2, late: false })
    // The player closes the room and opens it again: that tab comes late.
    receive(inRoom('|deinit'), inRoom(`${JOIN}\n${TURN}`), inRoom(MOVE))
    expect(half.followed()).toMatchObject({ turn: 2, late: true })
  })

  it('keeps a listener’s error from the client and the other listeners', () => {
    const { half, receive, received } = tab()
    half.onFollowed(() => {
      throw new Error('no room to draw in')
    })
    const second = vi.fn()
    half.onFollowed(second)
    receive(inRoom(JOIN), inRoom(MOVE))
    expect(second).toHaveBeenCalledOnce()
    expect(received).toHaveLength(2)
  })
})
