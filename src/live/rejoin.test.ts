import { describe, expect, it } from 'vitest'

import { rejoinOf, relayed } from './follow'
import { battleValue, NO_RELAY } from './relay'
import type { Relay } from './relay'
import { after, inRoom, JOIN, MOVE, ROOM, TURN } from './testing'

/** The server's word on the tab's user: a guest's, then the player's name. */
const GUEST = '|updateuser| Guest 3|0|101|{"blockChallenges":false}'
const NAMED = '|updateuser| Bob|1|101|{"blockChallenges":false}'
/** The battle as a watcher gets it: the player's own Pokémon in percent, not in points. */
const WATCHED_JOIN = JOIN.replace('Dragonite, M|300/300', 'Dragonite, M|100/100')

/** A reloaded Showdown tab: its join goes out as a guest's, the name comes back after it, and the
 * server sends the player's request alone, with no join of the player's own. */
const RACED = [
  GUEST,
  '|challstr|4|abc',
  inRoom(WATCHED_JOIN),
  NAMED,
  inRoom('|j|☆Bob'),
  inRoom(MOVE),
]

const commandsOf = (relay: Relay) => rejoinOf(relay).commands

// Scene: the player reloads their Showdown tab during a battle. The client joins the battle before
// its name is back, so the server sends it the watcher's battle; the add-on must not hand that to
// the page, and makes the client leave and join the battle again once the name is back.
describe('a battle joined before the tab’s name', () => {
  it('hands the page nothing of the watcher’s battle and asks to join again once', () => {
    const raced = after(...RACED)
    expect(battleValue(raced)).toBeUndefined()
    expect(commandsOf(raced)).toEqual([
      { room: '', text: `/leave ${ROOM}` },
      { room: '', text: `/join ${ROOM}` },
    ])
    const sent = rejoinOf(raced).relay
    expect(commandsOf(sent)).toEqual([])
    expect(commandsOf(relayed(sent, inRoom(MOVE)))).toEqual([])
  })

  it('waits through the leave for the player’s own join, then follows it', () => {
    const sent = rejoinOf(after(...RACED)).relay
    const left = [inRoom('|deinit'), inRoom('|request|null')].reduce(relayed, sent)
    expect(battleValue(left)).toBeUndefined()
    expect(left.state).toBe('playing')
    const back = [inRoom(JOIN), inRoom(MOVE)].reduce(relayed, left)
    expect(battleValue(back)).toMatchObject({
      room: ROOM,
      messages: [JOIN, MOVE],
      state: 'playing',
    })
    expect(commandsOf(back)).toEqual([])
    expect(battleValue(relayed(back, inRoom(TURN)))?.messages).toEqual([JOIN, MOVE, TURN])
  })

  it('holds its battle while it joins again', () => {
    const sent = rejoinOf(after(...RACED)).relay
    const other = 'battle-gen5ou-1000000002'
    const elsewhere = relayed(sent, `>${other}\n${JOIN}`)
    expect(elsewhere.room).toBe(ROOM)
  })

  // Scene: the add-on sent the leave and the join, and the server refuses the join. The tab lets
  // the battle go, so the next battle of the player's can reach the page.
  it.each([
    ['refused', '|noinit|joinfailed|You are banned from this room.'],
    ['gone', `|noinit|nonexistent|The room "${ROOM}" does not exist.`],
  ])('lets the battle go when its join again is %s', (_, line) => {
    const failed = relayed(rejoinOf(after(...RACED)).relay, inRoom(line))
    expect(failed).toMatchObject({ room: ROOM, state: 'gone', rejoin: undefined })
    const other = 'battle-gen5ou-1000000002'
    expect(relayed(failed, `>${other}\n${JOIN}`).room).toBe(other)
  })

  // Scene: the tab waits for a press of Join my battle, and the battle ends in Showdown meanwhile.
  it('lets a battle go that ends before it asked to join again', () => {
    const over = relayed(after(...RACED), inRoom('|\n|win|Alice'))
    expect(over).toEqual({ ...NO_RELAY, user: 'named', joins: 1 })
    expect(commandsOf(over)).toEqual([])
  })
})

// Scene: the player reloads their Showdown tab during a battle, and the client joins the battle of
// its address before the add-on hooks it (the new client connects before DOMContentLoaded). The tab
// hears the name and the player's request, but never the join: it asks to join again.
describe('a battle whose join the tab missed', () => {
  const MISSED = [NAMED, inRoom('|j|☆Bob'), inRoom(MOVE)]

  it('hands the page nothing and asks to join again once', () => {
    const missed = after(...MISSED)
    expect(battleValue(missed)).toBeUndefined()
    expect(commandsOf(missed)).toEqual([
      { room: '', text: `/leave ${ROOM}` },
      { room: '', text: `/join ${ROOM}` },
    ])
    expect(commandsOf(rejoinOf(missed).relay)).toEqual([])
  })

  it('follows the battle from the join that comes back', () => {
    const sent = rejoinOf(after(...MISSED)).relay
    const back = [inRoom('|deinit'), inRoom('|request|null'), inRoom(JOIN), inRoom(MOVE)].reduce(
      relayed,
      sent,
    )
    expect(battleValue(back)).toMatchObject({
      room: ROOM,
      messages: [JOIN, MOVE],
      state: 'playing',
    })
    expect(back.requestId).toBe(7)
  })

  // Scene: the tab waits for a press of Join my battle, and the battle closes meanwhile.
  it('lets a battle go that closes before it asked to join again', () => {
    const gone = relayed(after(...MISSED), inRoom('|deinit'))
    expect(gone.state).toBe('gone')
    expect(gone.rejoin).toBeUndefined()
    expect(commandsOf(gone)).toEqual([])
  })
})

describe('a battle joined after the tab’s name', () => {
  // Scene: the player challenges from Showdown's home page, named; their battle opens.
  it('asks for no new join', () => {
    const named = after(GUEST, NAMED, inRoom(JOIN), inRoom(MOVE))
    expect(commandsOf(named)).toEqual([])
    expect(battleValue(named)?.messages).toEqual([JOIN, MOVE])
  })

  // Scene: a stand-in or a client that never says its user's name before the battle.
  it('asks for none when the tab never heard of its user', () => {
    const unknown = after(inRoom(JOIN), inRoom(MOVE))
    expect(commandsOf(unknown)).toEqual([])
    expect(battleValue(unknown)?.messages).toEqual([JOIN, MOVE])
  })

  it('keeps the relay as it is when the name does not change', () => {
    const named = after(NAMED)
    expect(relayed(named, NAMED)).toBe(named)
    expect(after(GUEST, NAMED)).toEqual(named)
    expect({ ...after(NAMED), user: NO_RELAY.user }).toEqual(NO_RELAY)
  })
})
