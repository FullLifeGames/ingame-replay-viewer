import { describe, expect, it } from 'vitest'

import { relayed } from './follow'
import { battleValue, NO_RELAY, RELAY_VERSION } from './relay'
import { after, at, inRoom, JOIN, MOVE, OTHER, ROOM, TURN } from './testing'

const NONEXISTENT = '|noinit|nonexistent|The room "battle-gen5ou-1000000001" does not exist.'

/** The battle followed, with the request whose ID is 7 open. */
const OPEN = after(inRoom(JOIN), inRoom(MOVE))

describe('the battle the relay follows', () => {
  it('passes only the battle room’s messages', () => {
    const outside = [
      '|pm|~|Alice|hi',
      '|challstr|4|abc',
      '|updateuser| Alice|1|1|{}',
      '>lobby\n|c|Alice|hi',
      '>battle-Gen5OU-1000000001\n|c|Alice|hi',
      `>${ROOM}`,
    ]
    expect(after(...outside)).toBe(NO_RELAY)
    const others = [...outside, at(OTHER)(JOIN), at(OTHER)(MOVE)]
    const followed = after(inRoom(JOIN))
    expect(battleValue(followed)).toEqual({
      version: RELAY_VERSION,
      room: ROOM,
      messages: [JOIN],
      state: 'playing',
    })
    expect(others.reduce(relayed, followed)).toBe(followed)
    expect(after(at(`${ROOM}-pw1234`)(JOIN)).room).toBe(`${ROOM}-pw1234`)
  })

  it('starts the list anew at a join', () => {
    expect(after(inRoom(JOIN), inRoom(TURN), inRoom(JOIN)).messages).toEqual([JOIN])
  })

  it('keeps each message by itself', () => {
    const chat = '|c|☆Alice|hi\n|c|☆Bob|hi\n'
    expect(after(inRoom(JOIN), inRoom(TURN), inRoom(chat)).messages).toEqual([JOIN, TURN, chat])
  })

  it('asks for a reload when the first battle message is no join', () => {
    const part = after(inRoom(TURN), inRoom(MOVE))
    expect(battleValue(part)).toEqual({
      version: RELAY_VERSION,
      room: ROOM,
      messages: [],
      state: 'reload',
    })
    expect(relayed(part, inRoom(JOIN))).toMatchObject({ messages: [JOIN], state: 'playing' })
  })

  it('ignores a join it cannot make yet, and marks a battle that is gone', () => {
    const name = inRoom('|noinit|namerequired|You must have a name in order to join this room.')
    expect(after(name)).toBe(NO_RELAY)
    const joined = after(inRoom(JOIN))
    expect(relayed(joined, name)).toBe(joined)
    const gone = relayed(joined, inRoom(NONEXISTENT))
    expect(gone).toMatchObject({ room: ROOM, messages: [JOIN], state: 'gone' })
    expect(relayed(gone, inRoom('|init|battle\n|title|Alice vs. Bob')).state).toBe('gone')
    expect(after(inRoom(JOIN), inRoom('|deinit')).state).toBe('gone')
    expect(after(inRoom(NONEXISTENT))).toMatchObject({ room: ROOM, state: 'gone' })
  })

  it('marks a battle ended at its win or tie, in a join too', () => {
    expect(OPEN.ended).toBe(false)
    expect(relayed(OPEN, inRoom('|\n|win|Alice')).ended).toBe(true)
    expect(after(inRoom(JOIN), inRoom('|\n|tie'), inRoom(TURN)).ended).toBe(true)
    expect(after(inRoom(`${JOIN}\n|win|Alice`)).ended).toBe(true)
    expect(after(inRoom(`${JOIN}\n|win|Alice`), inRoom(JOIN)).ended).toBe(false)
  })
})
