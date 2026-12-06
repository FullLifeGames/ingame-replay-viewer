import { describe, expect, it } from 'vitest'

import {
  battleValue,
  closing,
  commandFor,
  goesOn,
  isWanted,
  mayWrite,
  NO_RELAY,
  relayed,
  RELAY_KEYS,
  RELAY_VERSION,
  storedBattle,
  tailAfter,
} from './relay'
import type { ChoiceValue, Relay } from './relay'
import { requestLine } from './testing'

const ROOM = 'battle-gen5ou-1000000001'
const OTHER = 'battle-gen5ou-1000000002'
const NOW = 1_800_000_000_000
const HOURS = 60 * 60 * 1000

const at =
  (room: string) =>
  (body: string): string =>
    `>${room}\n${body}`
const inRoom = at(ROOM)
const after = (...texts: string[]): Relay => texts.reduce(relayed, NO_RELAY)

const JOIN = [
  '|init|battle',
  '|title|Alice vs. Bob',
  '|j|☆Alice',
  '|j|☆Bob',
  '|gametype|singles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|gen|5',
  '|',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p2a: Dragonite|Dragonite, M|300/300',
  '|turn|1',
].join('\n')
const TURN = '|\n|t:|1700000010\n|move|p2a: Dragonite|Splash|p2a: Dragonite\n|-nothing\n|\n|turn|2'
const MOVE = requestLine({ active: [{ moves: [{ move: 'Splash', id: 'splash' }] }] })
const LATER = MOVE.replace('"rqid":7', '"rqid":9')
const NONEXISTENT = '|noinit|nonexistent|The room "battle-gen5ou-1000000001" does not exist.'

/** The battle followed, with the request whose ID is 7 open. */
const OPEN = after(inRoom(JOIN), inRoom(MOVE))

const choice = (fields: Partial<Record<keyof ChoiceValue, unknown>> = {}): object => ({
  version: RELAY_VERSION,
  room: ROOM,
  press: 1,
  choice: 'move 1|7',
  ...fields,
})
const refusalOf = (relay: Relay, value: unknown): string | undefined =>
  commandFor(relay, value).sent.refused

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
})

describe('what leaves the Showdown tab', () => {
  it('lets nothing out before the press', () => {
    expect(isWanted({ version: RELAY_VERSION, at: NOW - 60_000 }, NOW)).toBe(true)
    for (const value of [
      undefined,
      null,
      'wanted',
      { version: RELAY_VERSION, at: NOW - 2 * HOURS },
      { version: RELAY_VERSION, at: NOW + 60_000 },
      { version: RELAY_VERSION, at: String(NOW) },
      { version: 2, at: NOW },
    ]) {
      expect(isWanted(value, NOW), JSON.stringify(value)).toBe(false)
    }
  })

  it('claims the battle for the first tab', () => {
    const stored = (room: string, state: string): object => ({
      version: RELAY_VERSION,
      room,
      messages: [],
      state,
    })
    expect(mayWrite(stored(OTHER, 'playing'), ROOM)).toBe(false)
    expect(mayWrite(stored(OTHER, 'reload'), ROOM)).toBe(false)
    expect(mayWrite(stored(OTHER, 'playing'), undefined)).toBe(false)
    expect(mayWrite(undefined, ROOM)).toBe(true)
    expect(mayWrite(stored(ROOM, 'playing'), ROOM)).toBe(true)
    expect(mayWrite(stored(OTHER, 'gone'), ROOM)).toBe(true)
    expect(mayWrite(stored(OTHER, 'closed'), ROOM)).toBe(true)
    expect(mayWrite({ version: RELAY_VERSION, messages: [], state: 'unknown-client' }, ROOM)).toBe(
      true,
    )
    expect(mayWrite({ ...stored(OTHER, 'playing'), version: 2 }, ROOM)).toBe(true)
  })

  it('marks a closed tab, and keeps a battle that is gone', () => {
    expect(battleValue(closing(OPEN))).toMatchObject({ room: ROOM, state: 'closed' })
    expect(closing(after(inRoom(JOIN), inRoom('|deinit'))).state).toBe('gone')
    expect(battleValue(closing(NO_RELAY))).toBeUndefined()
    expect(battleValue({ ...NO_RELAY, state: 'unknown-client' })).toEqual({
      version: RELAY_VERSION,
      messages: [],
      state: 'unknown-client',
    })
    expect(new Set(Object.values(RELAY_KEYS)).size).toBe(4)
  })
})

describe('the choice the relay sends', () => {
  it.each(['move 1|7', 'switch 3|7'])('sends a move or a switch: %s', (text) => {
    const { command, sent } = commandFor(OPEN, choice({ choice: text }))
    expect({ command, sent }).toEqual({
      command: { room: ROOM, text: `/choose ${text}` },
      sent: { version: RELAY_VERSION, press: 1 },
    })
  })

  it.each([
    'team 1|7',
    '/forfeit',
    'hello',
    'move 1|7\n/forfeit',
    'move 5|7',
    'switch 7|7',
    'move 1',
  ])('sends a move or a switch and nothing else: %j', (text) => {
    const { command, sent } = commandFor(OPEN, choice({ choice: text }))
    expect({ command, sent }).toEqual({
      command: undefined,
      sent: { version: RELAY_VERSION, press: 1, refused: 'kind' },
    })
  })

  it('one press, one choice', () => {
    const first = commandFor(OPEN, choice({ press: 2 }))
    expect(first.command).toBeDefined()
    expect(refusalOf(first.relay, choice({ press: 2, choice: 'switch 3|7' }))).toBe('repeat')
    for (const refused of ['move 1|6', 'team 1|7']) {
      const { relay } = commandFor(OPEN, choice({ press: 2, choice: refused }))
      expect(refusalOf(relay, choice({ press: 2 })), refused).toBe('repeat')
    }
    expect(commandFor(OPEN, choice({ press: 2, room: OTHER })).relay).toBe(OPEN)
    expect(refusalOf(first.relay, choice({ press: 1 }))).toBe('repeat')
    expect(commandFor(first.relay, choice({ press: 3 })).command).toBeDefined()
  })

  it('refuses a late choice', () => {
    expect(refusalOf(OPEN, choice({ choice: 'move 1|6' }))).toBe('late')
    expect(refusalOf(relayed(OPEN, inRoom('|request|null')), choice())).toBe('late')
    expect(refusalOf(relayed(OPEN, inRoom('|request|')), choice())).toBe('late')
    expect(refusalOf(relayed(OPEN, inRoom('|request|{"rqid"')), choice())).toBe('late')
    expect(refusalOf(OPEN, choice({ room: OTHER }))).toBe('room')
    expect(refusalOf(relayed(OPEN, inRoom(LATER)), choice({ choice: 'move 1|9' }))).toBe(undefined)
  })

  it('a message that begins with chat holds only chat', () => {
    for (const body of [`|c|☆Alice|hi\n${LATER}`, `|\n|t:|1700000010\n${LATER}`]) {
      const relay = relayed(OPEN, inRoom(body))
      expect(relay.requestId).toBe(7)
      expect(refusalOf(relay, choice({ choice: 'move 1|9' }))).toBe('late')
    }
  })

  it('refuses a choice of another version or shape, and one with no battle', () => {
    expect(refusalOf(OPEN, choice({ version: 2 }))).toBe('version')
    expect(commandFor(OPEN, 'move 1|7').sent).toEqual({
      version: RELAY_VERSION,
      press: 0,
      refused: 'shape',
    })
    for (const fields of [
      { room: 1 },
      { press: '1' },
      { press: 0 },
      { press: 1.5 },
      { choice: 1 },
    ]) {
      expect(refusalOf(OPEN, choice(fields)), JSON.stringify(fields)).toBe('shape')
    }
    expect(refusalOf(NO_RELAY, choice())).toBe('no-battle')
    expect(refusalOf(after(inRoom(TURN), inRoom(MOVE)), choice())).toBe('no-battle')
    expect(refusalOf(relayed(OPEN, inRoom('|deinit')), choice())).toBe('no-battle')
  })
})

describe('a reloaded Showdown tab', () => {
  it('goes on after a reload', () => {
    const log = `${JOIN}\n${TURN}\n`
    expect(goesOn(log, `${log}|\n|turn|3\n`)).toBe(true)
    expect(goesOn(log, `${JOIN}\n|turn|2\n`)).toBe(false)
    expect(goesOn('', log)).toBe(true)
  })

  it('goes on after a reload when the player lines alone differ', () => {
    // The server sends a player's line twice to the tab that joins, in the join and after it; the
    // next join's log holds it once.
    const player = '|player|p2|Bob|2|\n'
    const played = `${player}${player}|t:|1700000000\n|gametype|singles\n`
    const now = `${player}|t:|1700000000\n|gametype|singles\n|player|p2|\n${player}|turn|3\n`
    expect(goesOn(played, now)).toBe(true)
    expect(goesOn(played, `${player}|t:|1700000000\n|gametype|doubles\n`)).toBe(false)
  })

  it('gives what a reloaded log adds', () => {
    const log = `${JOIN}\n${TURN}\n`
    expect(tailAfter(log, log)).toBe('')
    const player = '|player|p2|Bob|2|\n'
    expect(tailAfter(`${player}${log}${player}`, `${log}${player}`)).toBe('')
    expect(tailAfter(log, `${log}|\n|turn|3\n`)).toBe('|\n|turn|3\n')
    expect(tailAfter(log, `${JOIN}\n|turn|2\n`)).toBe('')
  })
})

describe('a stored battle', () => {
  // Scene: our page reads `irv-battle` before it hands the game anything; a value another version
  // of the add-on wrote, or one it cannot read, counts as no battle.
  it('reads a battle of this version and shape alone', () => {
    const value = {
      version: RELAY_VERSION,
      room: ROOM,
      messages: ['|init|battle'],
      state: 'playing',
    }
    expect(storedBattle(value)).toEqual(value)
    const noRoom = { version: RELAY_VERSION, messages: [], state: 'unknown-client' }
    expect(storedBattle(noRoom)).toEqual(noRoom)
    for (const bad of [
      undefined,
      'battle',
      { ...value, version: 2 },
      { ...value, room: 7 },
      { ...value, messages: '|init|battle' },
      { ...value, messages: ['|init|battle', 7] },
      { ...value, state: 'asleep' },
    ]) {
      expect(storedBattle(bad), JSON.stringify(bad)).toBeUndefined()
    }
  })
})
