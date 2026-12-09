import { describe, expect, it } from 'vitest'

import { relayed } from './follow'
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
  it('asks for a reload only for the player’s battle that came without its join', () => {
    expect(after(inRoom(TURN))).toBe(NO_RELAY)
    const part = after(inRoom(TURN), inRoom(MOVE))
    expect(battleValue(part)).toEqual({
      version: RELAY_VERSION,
      room: ROOM,
      messages: [],
      state: 'reload',
    })
    expect(part.mine).toBe(true)
    expect(relayed(part, inRoom(JOIN))).toMatchObject({ messages: [JOIN], state: 'playing' })
    const late = pressed(2, inRoom(JOIN), inRoom(MOVE), inRoom(WIN), at(OTHER)(MOVE))
    expect(late).toMatchObject({ room: OTHER, messages: [], state: 'reload', press: 2 })
  })

  // Scene: the player's second battle showed without its join, and the tab asks for a reload. The
  // player plays that battle to its end in Showdown without the reload. The tab holds it and goes on
  // asking: the next battle's join waits for the reload or for the room to go.
  it('holds a battle that asks for a reload past its end', () => {
    const third = at('battle-gen5ou-1000000003')
    const late = pressed(2, inRoom(JOIN), inRoom(MOVE), inRoom(WIN), at(OTHER)(MOVE))
    const over = relayed(late, at(OTHER)(WIN))
    expect(over).toBe(late)
    expect(battleValue(over)).toMatchObject({ room: OTHER, state: 'reload' })
    expect(relayed(over, third(JOIN))).toBe(over)
    const reloaded = relayed(over, at(OTHER)(JOIN))
    expect(reloaded).toMatchObject({ room: OTHER, messages: [JOIN], state: 'playing' })
    const gone = relayed(over, at(OTHER)('|deinit'))
    expect(relayed(gone, third(JOIN))).toMatchObject({ messages: [JOIN], state: 'playing' })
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
    expect(relayed(gone, inRoom('|init|battle\n|title|Alice vs. Bob')).state).toBe('gone')
    expect(relayed(OPEN, inRoom('|deinit')).state).toBe('gone')
    expect(after(inRoom(NONEXISTENT))).toBe(NO_RELAY)
  })

  it('marks a battle ended at its win or tie, in a join too', () => {
    expect(OPEN.ended).toBe(false)
    expect(relayed(OPEN, inRoom(WIN)).ended).toBe(true)
    expect(after(inRoom(JOIN), inRoom('|\n|tie'), inRoom(TURN)).ended).toBe(true)
    expect(after(inRoom(`${JOIN}\n|win|Alice`)).ended).toBe(true)
    expect(after(inRoom(`${JOIN}\n|win|Alice`), inRoom(JOIN)).ended).toBe(false)
  })
})
