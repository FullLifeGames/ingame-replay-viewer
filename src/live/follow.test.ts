import { describe, expect, it } from 'vitest'

import { rejoinOf, relayed } from './follow'
import { battleValue, NO_RELAY, RELAY_VERSION } from './relay'
import type { Relay } from './relay'
import { after, at, inRoom, JOIN, MOVE, OTHER, ROOM, TURN } from './testing'

const NONEXISTENT = '|noinit|nonexistent|The room "battle-gen5ou-1000000001" does not exist.'

/** The battle followed, with the request whose ID is 7 open. */
const OPEN = after(inRoom(JOIN), inRoom(MOVE))

const WIN = '|\n|win|Alice'

/** The relay after `texts`, from a tab that took `press` presses. */
const pressed = (press: number, ...texts: string[]): Relay =>
  texts.reduce(relayed, { ...NO_RELAY, press })

describe('the battle the relay follows', () => {
  // Scene: the add-on runs on every page of Showdown's client and hears chat rooms, private
  // messages and the global room; none of it reaches a relay but the user's name.
  it('passes nothing of a chat room, a private message or the global room', () => {
    const outside = [
      '|pm|~|Alice|hi',
      '|challstr|4|abc',
      '|updateuser| Alice|1|1|{}',
      '>lobby\n|c|Alice|hi',
      '>battle-Gen5OU-1000000001\n|c|Alice|hi',
      `>${ROOM}`,
    ]
    expect(after(...outside)).toEqual({ ...NO_RELAY, user: 'named' })
    const others = [...outside, at(OTHER)(JOIN), at(OTHER)(MOVE)]
    expect(others.reduce(relayed, OPEN)).toEqual({ ...OPEN, user: 'named' })
    expect(after(at(`${ROOM}-pw1234`)(JOIN)).room).toBe(`${ROOM}-pw1234`)
  })

  // Scene: the player watches a battle on Showdown; the server sends the watcher no request.
  it('follows no battle the player only watches', () => {
    const watched = after(inRoom(JOIN), inRoom(TURN))
    expect(watched).toMatchObject({ room: ROOM, messages: [JOIN, TURN], mine: false })
    expect(battleValue(watched)).toBeUndefined()
    expect(battleValue(relayed(watched, inRoom('|deinit')))).toBeUndefined()
  })

  it('follows the battle in which the server asks the player for a choice', () => {
    expect(battleValue(after(inRoom(JOIN)))).toBeUndefined()
    expect(battleValue(OPEN)).toEqual({
      version: RELAY_VERSION,
      room: ROOM,
      messages: [JOIN, MOVE],
      state: 'playing',
    })
    expect(OPEN.mine).toBe(true)
  })

  // Scene: the player watches a battle, then their own opens in the same tab.
  it('leaves a watched battle for the player’s own', () => {
    const own = after(at(OTHER)(JOIN), at(OTHER)(TURN), inRoom(JOIN), inRoom(MOVE))
    expect(own).toMatchObject({ room: ROOM, messages: [JOIN, MOVE], joins: 2, mine: true })
  })

  // Scene: the player starts a second battle in the same tab while the first one plays.
  it('keeps the player’s battle while another of theirs opens', () => {
    const second = [at(OTHER)(JOIN), at(OTHER)(MOVE), at(OTHER)(TURN)]
    expect(second.reduce(relayed, OPEN)).toBe(OPEN)
  })

  // Scene: the player's battle ends or goes, and their next one opens in the same tab.
  it.each([
    ['ended', WIN],
    ['went', '|deinit'],
  ])('takes the player’s next battle once the first %s', (_, last) => {
    const next = pressed(3, inRoom(JOIN), inRoom(MOVE), inRoom(last), at(OTHER)(JOIN))
    expect(battleValue(next)).toBeUndefined()
    expect(relayed(next, at(OTHER)(MOVE))).toMatchObject({
      room: OTHER,
      messages: [JOIN, MOVE],
      state: 'playing',
      ended: false,
      joins: 2,
      press: 3,
      mine: true,
    })
  })

  // Scene: the player's battle opened before the add-on hooked the client, or a second battle of
  // theirs shows after the first ended without its join.
  it('asks to join again only for the player’s battle that came without its join', () => {
    expect(after(inRoom(TURN))).toBe(NO_RELAY)
    const part = after(inRoom(TURN), inRoom(MOVE))
    expect(battleValue(part)).toBeUndefined()
    expect(part).toMatchObject({ room: ROOM, state: 'reload', mine: true, rejoin: 'due' })
    expect(relayed(part, inRoom(JOIN))).toMatchObject({ messages: [JOIN], state: 'playing' })
    const late = pressed(2, inRoom(JOIN), inRoom(MOVE), inRoom(WIN), at(OTHER)(MOVE))
    expect(late).toMatchObject({ room: OTHER, messages: [], state: 'reload', press: 2 })
    expect(late.rejoin).toBe('due')
  })

  // Scene: the player's second battle showed without its join, and the tab waits to join it again.
  // The player plays that battle to its end in Showdown first. The tab lets it go at its win or
  // tie, so no later press joins an ended battle, and the next battle's join starts a candidate.
  it.each([
    ['win', WIN],
    ['tie', '|\n|tie'],
  ])('lets a battle that waits for its join go at its %s', (_, end) => {
    const third = 'battle-gen5ou-1000000003'
    const late = pressed(2, inRoom(JOIN), inRoom(MOVE), inRoom(WIN), at(OTHER)(MOVE))
    expect(relayed(late, at(OTHER)(TURN))).toBe(late)
    expect(relayed(late, at(third)(JOIN))).toBe(late)
    const over = relayed(late, at(OTHER)(end))
    expect(over).toEqual({ ...NO_RELAY, press: 2, joins: 1 })
    expect(battleValue(over)).toBeUndefined()
    expect(rejoinOf(over).commands).toEqual([])
    const next = relayed(over, at(third)(JOIN))
    expect(next).toMatchObject({ room: third, messages: [JOIN], state: 'playing', joins: 2 })
  })

  it('starts the list anew at a join', () => {
    expect(after(inRoom(JOIN), inRoom(TURN), inRoom(JOIN)).messages).toEqual([JOIN])
    expect(relayed(OPEN, inRoom(JOIN))).toMatchObject({ messages: [JOIN], mine: true })
  })

  it('keeps each message by itself', () => {
    const chat = '|c|☆Alice|hi\n|c|☆Bob|hi\n'
    expect(after(inRoom(JOIN), inRoom(TURN), inRoom(chat)).messages).toEqual([JOIN, TURN, chat])
  })

  // Scene: a tab opened at the address of a battle that no longer exists leaves the page as it was.
  it('ignores a join it cannot make yet, and marks a battle that is gone', () => {
    const name = inRoom('|noinit|namerequired|You must have a name in order to join this room.')
    expect(after(name)).toBe(NO_RELAY)
    expect(relayed(OPEN, name)).toBe(OPEN)
    const gone = relayed(OPEN, inRoom(NONEXISTENT))
    expect(gone).toMatchObject({ room: ROOM, messages: [JOIN, MOVE], state: 'gone' })
    // A join counts after it too, since only the server sends one: the room is back (#230).
    const back = relayed(gone, inRoom(JOIN))
    expect(back).toMatchObject({ state: 'playing', messages: [JOIN], joins: 2 })
    // Every other message of a battle that is gone changes nothing.
    for (const text of [TURN, MOVE, WIN, '|deinit', NONEXISTENT]) {
      expect(relayed(gone, inRoom(text))).toBe(gone)
    }
    expect(relayed(OPEN, inRoom('|deinit')).state).toBe('gone')
    expect(after(inRoom(NONEXISTENT))).toBe(NO_RELAY)
  })

  // Scene: the player closes their battle's room in Showdown and opens it again in the same tab.
  // The server sends the join with the whole log, then the request.
  it.each([
    ['left', '|deinit'],
    ['was gone', NONEXISTENT],
  ])('follows its battle again at a join after it %s', (_, notice) => {
    const left = relayed({ ...OPEN, user: 'named' }, inRoom(notice))
    const back = relayed(left, inRoom(JOIN))
    expect(back).toMatchObject({ room: ROOM, messages: [JOIN], state: 'playing' })
    expect(back).toMatchObject({ joins: 2, watched: false, ended: false })
    expect(back.requestId).toBeUndefined()
    const asked = relayed(back, inRoom(MOVE))
    expect(asked).toMatchObject({ messages: [JOIN, MOVE], requestId: 7, mine: true })
    expect(battleValue(asked)).toMatchObject({ room: ROOM, state: 'playing' })
    // A guest's join brings the watcher's battle, as any join of a guest does.
    expect(relayed({ ...left, user: 'guest' }, inRoom(JOIN)).watched).toBe(true)
  })

  // Scene: the player picked on Showdown and reloads. The server tells the choice it holds beside the
  // request, and our page hears that there is one and never which (#270).
  it('cuts the choice out of the line that names it', () => {
    const chat = '|c|☆Alice|look: |sentchoice|move 1\n|c|☆Bob|\\n|sentchoice|move 2'
    const held = `${MOVE}\n|sentchoice|move 1 terastallize`
    expect(after(inRoom(JOIN), inRoom(held)).messages).toEqual([JOIN, `${MOVE}\n|sentchoice|`])
    const told = [JOIN, MOVE, '|sentchoice|switch 3', chat, `${TURN}\n|sentchoice|move 2\n|`]
    expect(after(...told.map(inRoom)).messages).toEqual([
      JOIN,
      MOVE,
      '|sentchoice|',
      chat,
      `${TURN}\n|sentchoice|\n|`,
    ])
    const join = `${JOIN}\n${held}`
    const cut = `${JOIN}\n${MOVE}\n|sentchoice|`
    expect(after(inRoom(join))).toMatchObject({ messages: [cut], requestId: 7 })
    expect(relayed(OPEN, inRoom(join))).toMatchObject({ messages: [cut], requestId: 7, joins: 2 })
  })

  it('marks a battle ended at its win or tie, in a join too', () => {
    expect(OPEN.ended).toBe(false)
    expect(relayed(OPEN, inRoom(WIN)).ended).toBe(true)
    expect(after(inRoom(JOIN), inRoom('|\n|tie'), inRoom(TURN)).ended).toBe(true)
    expect(after(inRoom(`${JOIN}\n|win|Alice`)).ended).toBe(true)
    expect(after(inRoom(`${JOIN}\n|win|Alice`), inRoom(JOIN)).ended).toBe(false)
  })
})
