import { describe, expect, it } from 'vitest'

import { rejoinOf, relayed } from './follow'
import { ownPicked, ownRequest, ownStands } from './own-pick'
import { battleValue, type Relay } from './relay'
import { after, inRoom, JOIN, MOVE, requestLine, TURN } from './testing'

// The open request of MOVE has the ID 7. Invented teams and rooms.
const open = () => after(inRoom(JOIN), inRoom(MOVE))
const picked = () => ownPicked(open(), 'picked')
const then = (relay: Relay, ...texts: string[]) => texts.reduce(relayed, relay)
const NEXT = requestLine({ active: [{ moves: [] }] }).replace('"rqid":7', '"rqid":9')

describe('a pick the player made among Showdown’s own buttons', () => {
  it('answers the open request', () => {
    expect(ownRequest(picked())).toBe(7)
    expect(battleValue(picked())?.own).toBe(7)
  })

  it('leaves the value as before without one', () => {
    expect(battleValue(open())).not.toHaveProperty('own')
  })

  it('stays past the battle’s other lines', () => {
    expect(ownRequest(then(picked(), inRoom('|\n|inactive|Bob has 90 seconds left.')))).toBe(7)
  })

  it('goes with Cancel', () => {
    expect(ownRequest(ownPicked(picked(), 'undone'))).toBeUndefined()
  })

  it('goes with the next request', () => {
    expect(ownRequest(then(picked(), inRoom(TURN), inRoom(NEXT)))).toBeUndefined()
    expect(ownRequest(then(picked(), inRoom('|request|')))).toBeUndefined()
  })

  it.each(['[Invalid choice] Sorry, too late to make a different move', '[Unavailable choice] No'])(
    'goes when Showdown refuses it: %s',
    (why) => {
      expect(ownRequest(then(picked(), inRoom(`|error|${why}`)))).toBeUndefined()
    },
  )

  it('stays past an error that refuses no choice', () => {
    expect(ownRequest(then(picked(), inRoom('|error|/foo is not a command')))).toBe(7)
  })

  it.each(['|\n|win|Alice', '|\n|tie'])('goes with the battle’s end: %s', (end) => {
    expect(ownRequest(then(picked(), inRoom(end)))).toBeUndefined()
  })

  it('goes with a join of the battle, though the request comes again', () => {
    expect(ownRequest(then(picked(), inRoom(JOIN), inRoom(MOVE)))).toBeUndefined()
  })

  it('goes while the tab waits for its join', () => {
    const watched = after('|updateuser| Guest 3|0|101|{}', inRoom(JOIN), inRoom(MOVE))
    expect(ownRequest(ownPicked(watched, 'picked'))).toBeUndefined()
    const due: Relay = { ...picked(), rejoin: 'due' }
    expect(ownRequest(due)).toBeUndefined()
    expect(ownRequest(rejoinOf(due).relay)).toBeUndefined()
  })

  it('goes with the room', () => {
    expect(ownRequest(then(picked(), inRoom('|deinit')))).toBeUndefined()
  })

  it('counts for nothing while the client is offline', () => {
    expect(ownRequest(ownPicked(open(), 'picked', true))).toBeUndefined()
  })

  it('counts for nothing without an open request', () => {
    expect(ownRequest(ownPicked(after(inRoom(JOIN)), 'picked'))).toBeUndefined()
  })

  it('is the same relay when nothing changes', () => {
    const relay = picked()
    expect(ownPicked(relay, 'picked')).toBe(relay)
    const none = open()
    expect(ownPicked(none, 'undone')).toBe(none)
  })
})

describe('whether a page says that the player picked on Showdown', () => {
  it('says it for the open request alone', () => {
    expect(ownStands(7, 7, undefined)).toBe(true)
    expect(ownStands(7, 9, undefined)).toBe(false)
    expect(ownStands(undefined, undefined, undefined)).toBe(false)
  })

  it('leaves it once the game handed out a pick for that request', () => {
    expect(ownStands(7, 7, 7)).toBe(false)
    expect(ownStands(9, 9, 7)).toBe(true)
  })
})
