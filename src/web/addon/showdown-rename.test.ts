import { describe, expect, it } from 'vitest'

import { followedOf, missedJoin, relayed } from '../../live/follow'
import { battleValue, commandFor, NO_RELAY, RELAY_VERSION } from '../../live/relay'
import { after, inRoom as inLiveRoom } from '../../live/testing'
import { REJOIN_MS } from './room-wait'
import { battle, playing, SCENE, tab } from './room-view-testing'
import { anotherTab, inRoom, JOIN, liveTabs, MOVE, OTHER, ROOM, TURN } from './testing'

// Scene: the player makes the battle private with /hideroom, or its rating's name makes it so. The
// server gives the room another ID in a `|noinit|rename|` and sends all that follows under it (#260).

const HIDDEN = `${ROOM}-abc123pw`
const rename = (from: string, to: string) => inRoom(`|noinit|rename|${to}|Alice vs. Bob`, from)
const HIDE = rename(ROOM, HIDDEN)
const SHOW = rename(HIDDEN, ROOM)

describe('the relay of a battle that got another room', () => {
  const open = () => after(inLiveRoom(JOIN), inLiveRoom(MOVE))

  it('follows it there and back with its log and its request', () => {
    const hidden = relayed(open(), HIDE)
    expect(battleValue(hidden)).toMatchObject({ room: HIDDEN, messages: [JOIN, MOVE] })
    expect(followedOf(hidden)).toEqual({ room: HIDDEN, turn: 1, ended: false, late: false })
    const played = relayed(hidden, inRoom(TURN, HIDDEN))
    expect(battleValue(relayed(played, SHOW))).toMatchObject({
      room: ROOM,
      messages: [JOIN, MOVE, TURN],
    })
  })

  it('sends a pick handed out under the old ID to the new room', () => {
    const value = { version: RELAY_VERSION, room: ROOM, press: 1, choice: 'move 1|7' }
    expect(commandFor(relayed(open(), HIDE), value)).toMatchObject({
      command: { room: HIDDEN, text: '/choose move 1|7' },
      sent: { press: 1 },
    })
    expect(commandFor(open(), { ...value, room: OTHER }).sent.refused).toBe('room')
  })

  it('takes no other battle’s ID, and nothing from another room', () => {
    const relay = open()
    expect(relayed(relay, rename(ROOM, OTHER))).toBe(relay)
    expect(relayed(relay, rename(ROOM, 'lobby'))).toBe(relay)
    expect(relayed(relay, rename(OTHER, `${OTHER}-pw`))).toBe(relay)
  })

  // Scene: the connection was down while the battle became public.
  it('takes a join of the same battle under its other ID', () => {
    const hidden = relayed(open(), HIDE)
    const joined = [inRoom(`${JOIN}\n${TURN}`), inRoom(MOVE)].reduce(relayed, hidden)
    expect(battleValue(joined)).toMatchObject({ room: ROOM, messages: [`${JOIN}\n${TURN}`, MOVE] })
    expect(relayed(hidden, inRoom(TURN))).toBe(hidden)
  })

  // Scene: the add-on asked to join the old room again, which is gone by then.
  it('asks to join the new room when the old one’s join was due or on its way', () => {
    const due = missedJoin(NO_RELAY, ROOM)
    expect(relayed(due, HIDE)).toMatchObject({ room: HIDDEN, rejoin: 'due' })
    expect(relayed({ ...due, rejoin: 'sent' }, HIDE)).toMatchObject({
      room: HIDDEN,
      rejoin: 'due',
    })
  })
})

describe('the Showdown tabs of a battle that got another room', () => {
  it('write on under the press that took the battle, past two hours, one of the two', () => {
    const tabs = liveTabs()
    const second = anotherTab(tabs, 'second')
    tabs.addon.join()
    tabs.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(1_000)
    second.receive(inRoom(JOIN), inRoom(MOVE))
    tabs.clock.advance(3 * 60 * 60 * 1000)
    tabs.receive(HIDE)
    expect(tabs.addon.battle()).toMatchObject({ room: ROOM, claim: { tab: 'second' } })
    second.receive(HIDE)
    expect(tabs.addon.battle()).toMatchObject({ room: HIDDEN, claim: { tab: 'second' } })
    tabs.addon.choose('move 1|7')
    expect(tabs.sent).toEqual([])
    expect(second.sent.map(({ args }) => args)).toEqual([['/choose move 1|7', HIDDEN]])
  })
})

describe('the frame over a battle that got another room', () => {
  it('stays, follows the scene and keeps its page’s join', () => {
    const { frame, frames, rooms, follow, see, page, look } = playing()
    follow(battle(3))
    rooms.delete(ROOM)
    rooms.add(HIDDEN)
    follow(battle(3, { room: HIDDEN }))
    page.now += REJOIN_MS + 1
    see(HIDDEN)
    look()
    expect(frame.gone).toBe(false)
    expect(frame.place?.frame.top).toBe(SCENE.top)
    expect(frames).toHaveLength(1)
    expect(page.button).toBeUndefined()
    frame.heard.back()
    expect(page.button?.text).toBe('Back to Black 2')
  })

  it('stays the button’s battle too', () => {
    const { follow, see, page, press, frames } = tab()
    follow(battle(1, { room: HIDDEN }))
    see(HIDDEN)
    expect(page.button?.text).toBe('Play in Black 2')
    press()
    expect(frames).toHaveLength(1)
  })
})
