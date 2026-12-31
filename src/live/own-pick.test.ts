import { describe, expect, it } from 'vitest'

import { rejoinOf, relayed } from './follow'
import {
  gamePicked,
  judged,
  ownPicked,
  ownRequest,
  ownStands,
  standingPick,
  undoneRequest,
} from './own-pick'
import { battleValue, type Relay } from './relay'
import { after, inRoom, JOIN, MOVE, requestLine, TURN } from './testing'

// The open request of MOVE has the ID 7. Invented teams and rooms.
const open = () => after(inRoom(JOIN), inRoom(MOVE))
const picked = () => ownPicked(open(), 'picked')
const then = (relay: Relay, ...texts: string[]) => texts.reduce(relayed, relay)
/** The game's pick as the add-on sends it. */
const GAME = '/choose move 1|7'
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

  it.each(["[Invalid choice] Can't move: Your Dragonite is trapped", '[Unavailable choice] No'])(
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
    const game = gamePicked(none, GAME)
    expect(gamePicked(game, GAME)).toBe(game)
    expect(gamePicked(game, '/choose switch 3|7').game?.command).toBe('/choose switch 3|7')
    const twice = ownPicked(ownPicked(none, 'undone'), 'undone')
    expect(ownPicked(twice, 'undone')).toBe(twice)
    const waiting = after(inRoom(JOIN))
    expect(ownPicked(waiting, 'undone')).toBe(waiting)
  })
})

const CANT_UNDO =
  "|error|[Invalid choice] Can't undo: A trapping/disabling effect would cause undo to leak information"
const REFUSED_CANCELS = [
  CANT_UNDO,
  '|error|[Invalid choice] Sorry, too late to cancel; the next turn has already started',
  "|error|[Invalid choice] There's nothing to cancel",
]

// The relay cannot tell a pick of the game's made before the tab's reload, so it says every Cancel.
describe('a pick the player took back on Showdown', () => {
  it('is told with its request, also where the pick was the game’s', () => {
    const undone = ownPicked(open(), 'undone')
    expect(undoneRequest(undone)).toBe(7)
    expect(battleValue(undone)).toMatchObject({ undone: 7 })
    expect(battleValue(undone)).not.toHaveProperty('own')
    expect(battleValue(open())).not.toHaveProperty('undone')
  })

  it.each(REFUSED_CANCELS)('stands again when Showdown refuses the Cancel: %s', (why) => {
    const game = then(ownPicked(open(), 'undone'), inRoom(why))
    expect([undoneRequest(game), ownRequest(game)]).toEqual([undefined, undefined])
    const own = then(ownPicked(picked(), 'undone'), inRoom(why))
    expect([undoneRequest(own), ownRequest(own)]).toEqual([undefined, 7])
  })

  // Scene: a double click on Cancel. The first one worked, so the server has nothing left to cancel.
  it('stays taken back when a second Cancel finds nothing to cancel', () => {
    const twice = ownPicked(ownPicked(picked(), 'undone'), 'undone')
    const answered = then(twice, inRoom("|error|[Invalid choice] There's nothing to cancel"))
    expect([undoneRequest(answered), ownRequest(answered)]).toEqual([7, undefined])
    expect(ownRequest(then(twice, inRoom(CANT_UNDO)))).toBe(7)
  })

  it('ends with a new pick, the player’s or the game’s', () => {
    const undone = ownPicked(picked(), 'undone')
    const again = ownPicked(undone, 'picked')
    expect([undoneRequest(again), ownRequest(again)]).toEqual([undefined, 7])
    const game = gamePicked(undone, GAME)
    expect([undoneRequest(game), ownRequest(game)]).toEqual([undefined, undefined])
  })

  it('ends with a new request for the same turn, with a join and with the battle', () => {
    const undone = ownPicked(open(), 'undone')
    expect(undoneRequest(then(undone, inRoom(NEXT)))).toBeUndefined()
    expect(undoneRequest(then(undone, inRoom(JOIN), inRoom(MOVE)))).toBeUndefined()
    expect(undoneRequest(then(undone, inRoom('|\n|win|Alice')))).toBeUndefined()
  })

  it('is not told while the client is offline: the Cancel has not gone out', () => {
    const offline = ownPicked(picked(), 'undone', true)
    expect([undoneRequest(offline), ownRequest(offline)]).toEqual([undefined, undefined])
  })

  // Scene: the player cancels and picks anew before "Can't undo" comes: the first pick stands.
  it('leaves a pick made before the refusal came', () => {
    const again = ownPicked(ownPicked(picked(), 'undone'), 'picked')
    expect(ownRequest(then(again, inRoom(CANT_UNDO)))).toBe(7)
  })
})

describe('what Showdown’s error says of the choice it holds', () => {
  it.each([
    ["[Invalid choice] Can't move: no such move", 'refused'],
    ['[Unavailable choice] Can’t switch', 'refused'],
    ['[Invalid choice]', 'refused'],
    ['[Unavailable choice]', 'refused'],
    ["[Invalid choice] Can't undo: it would leak", 'stands'],
    ["[Invalid choice] There's nothing to cancel", 'stands'],
    ['/foo is not a command', undefined],
  ])('%s: %s', (error, what) => {
    expect(judged(error)).toBe(what)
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

// After a reload the add-on has no note of the pick; the server says at the join that it holds one.
describe('a pick that the server holds at the join (#270)', () => {
  const standing = () => after(inRoom(JOIN), inRoom(`${MOVE}\n|sentchoice|move 1`))
  const heldIn = (relay: Relay) => battleValue(relay)?.held

  it('is told with its request alone', () => {
    expect(battleValue(standing())).toMatchObject({ held: 7 })
    expect(battleValue(standing())).not.toHaveProperty('own')
    expect(battleValue(open())).not.toHaveProperty('held')
  })

  it('goes with a Cancel, and is back once Showdown refuses that', () => {
    const undone = ownPicked(standing(), 'undone')
    expect(battleValue(undone)).not.toHaveProperty('held')
    expect(heldIn(then(undone, inRoom(CANT_UNDO)))).toBe(7)
  })

  // Scene: our page loads anew after a pick in the game, and the Showdown tab does not.
  it('is told for the game’s pick that the add-on sent, with no part of its command', () => {
    const game = gamePicked(open(), GAME)
    expect(battleValue(game)).toMatchObject({ held: 7 })
    expect(battleValue(game)).not.toHaveProperty('own')
    expect(battleValue(game)).not.toHaveProperty('game')
    const undone = ownPicked(game, 'undone')
    expect(heldIn(undone)).toBeUndefined()
    expect(heldIn(then(undone, inRoom(CANT_UNDO)))).toBe(7)
    expect(heldIn(then(game, inRoom('|error|[Unavailable choice] No')))).toBeUndefined()
    expect(heldIn(then(game, inRoom(TURN), inRoom(NEXT)))).toBeUndefined()
    expect(battleValue(ownPicked(game, 'picked'))).toMatchObject({ own: 7 })
    expect(heldIn(ownPicked(game, 'picked'))).toBeUndefined()
  })

  it('ends with a later pick, whose Cancel does not bring it back', () => {
    expect(heldIn(ownPicked(standing(), 'picked'))).toBeUndefined()
    const again = ownPicked(ownPicked(standing(), 'undone'), 'picked')
    expect(heldIn(again)).toBeUndefined()
    expect(heldIn(then(ownPicked(again, 'undone'), inRoom(CANT_UNDO)))).toBeUndefined()
  })

  it('ends with its refusal, the next request, a join without one and the battle', () => {
    expect(heldIn(then(standing(), inRoom('|error|[Unavailable choice] No')))).toBeUndefined()
    expect(heldIn(then(standing(), inRoom(TURN), inRoom(NEXT)))).toBeUndefined()
    expect(heldIn(then(standing(), inRoom(JOIN), inRoom(MOVE)))).toBeUndefined()
    expect(heldIn(then(standing(), inRoom('|\n|win|Alice')))).toBeUndefined()
  })
})

describe('the pick that stands, as a page says it (#270)', () => {
  it('names Showdown for one that the add-on saw go out there, first', () => {
    expect(standingPick({ own: 7 })).toEqual({ request: 7, place: 'showdown' })
    expect(standingPick({ own: 7, held: 7 })).toEqual({ request: 7, place: 'showdown' })
  })

  it('names no place for one that the server holds', () => {
    expect(standingPick({ held: 7 })).toEqual({ request: 7, place: 'unknown' })
    expect(standingPick({})).toBeUndefined()
  })
})
