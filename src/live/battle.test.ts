import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { NAMED_KINDS } from '../script/census'
import { NO_BATTLE, receive } from './battle'
import type { LiveBattle } from './battle'
import { requestLine } from './testing'

const after = (...messages: string[]): LiveBattle => messages.reduce(receive, NO_BATTLE)

const JOIN = '|init|battle\n|title|Alice vs. Bob\n|j|☆Alice\n|j|☆Bob'
const INTRO = [
  '|t:|1700000000',
  '|gametype|singles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|3',
  '|teamsize|p2|3',
  '|gen|5',
  '|tier|[Gen 5] Custom Game',
  '|',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p2a: Dragonite|Dragonite, M|300/300',
  '|turn|1',
].join('\n')
const TURN = '|\n|t:|1700000010\n|move|p2a: Dragonite|Splash|p2a: Dragonite\n|-nothing\n|\n|turn|2'
const MOVE = requestLine({ active: [{ moves: [{ move: 'Splash', id: 'splash' }] }] })
const WAIT = requestLine({ wait: true })

describe('the log of a running battle', () => {
  it('holds the battle’s own lines, part after part, and builds with the player near', () => {
    const { log, player } = after(JOIN, INTRO, MOVE, '|c|☆Alice|hi', TURN, MOVE)
    expect(log).toBe(`${INTRO}\n${TURN}\n`)
    const { teams } = buildBattleScript(log, player)
    expect(teams.near.map(({ name }) => name)).toEqual(['Dragonite'])
  })

  it('keeps a spacer and the lines the battle script answers for, known or not', () => {
    const lines = ['', '|', '|-message|Bob forfeited.', '|newkind|p1a: Tyranitar', '|upkeep']
    expect(after(lines.join('\n'))).toEqual({ log: `${lines.join('\n')}\n`, dropped: [] })
  })

  it('starts again at |init|', () => {
    const first = after(JOIN, INTRO, MOVE, '|error|[Invalid choice] No', '|sentchoice|move 1')
    expect(receive(first, `${JOIN}\n${INTRO}`)).toEqual(after(`${JOIN}\n${INTRO}`))
  })

  it('begins after a reload as it began before', () => {
    const before = after(JOIN, INTRO, '|c|☆Alice|hi', '|inactive|Bob has 120 seconds left.')
    const again = after(`${JOIN}\n${INTRO}\n${TURN}`, MOVE)
    expect(again.log.startsWith(before.log)).toBe(true)
    expect(again.log).not.toBe(before.log)
  })

  it('ends in each line’s own place, once', () => {
    const messages = [JOIN, INTRO, MOVE, '|raw|<b>hi</b>', TURN, '|l|☆Alice', '|win|Bob']
    const { log, dropped } = after(...messages)
    const kept = [...log.split('\n').slice(0, -1), ...dropped.map(({ text }) => text)]
    expect(kept.sort()).toEqual(messages.join('\n').split('\n').sort())
  })
})

describe('the room’s lines', () => {
  it.each([
    ['|inactive|Time left: 150 sec this turn', 'timer'],
    ['|inactiveoff|Battle timer is now OFF.', 'timer'],
    ['|c|☆Alice|good luck', 'chat'],
    ['|c:|1700000001|☆Alice|good luck', 'chat'],
    ['|j|Carol', 'chat'],
    ['|l|Carol', 'chat'],
    ['|n|Dave|carol', 'chat'],
    ['Alice is ready.', 'room'],
    ['|raw|<b>hi</b>', 'room'],
    ['|uhtml|name|<b>hi</b>', 'room'],
    ['|bigerror|The server restarts.', 'room'],
    ['|error|[Invalid choice] No', 'room'],
    ['|sentchoice|move 1', 'room'],
    ['|request|null', 'room'],
    [MOVE, 'room'],
  ])('drops %s', (text, reason) => {
    const { log, dropped } = after(text)
    expect({ log, dropped }).toEqual({ log: '', dropped: [{ text, reason }] })
  })

  it('drops a player’s reconnect after the start, also within one message', () => {
    const back = '|player|p1|Alice|1|'
    const { dropped } = after(`${INTRO}\n${back}`, back)
    expect(dropped).toEqual([
      { text: back, reason: 'room' },
      { text: back, reason: 'room' },
    ])
  })

  const kinds = Object.keys(NAMED_KINDS) as Protocol.ArgName[]
  it.each(kinds.filter((kind) => NAMED_KINDS[kind]?.group === 'not in a replay log'))(
    'drops the kind %s, which no replay log holds',
    (kind) => {
      expect(after(kind).dropped).toEqual([{ text: kind, reason: 'room' }])
    },
  )
})

describe('the player’s decision', () => {
  it('opens with the request, which names the player', () => {
    const { player, request } = after(JOIN, INTRO, MOVE)
    expect(player).toBe('p2')
    expect(request).toMatchObject({ requestType: 'move', rqid: 7 })
  })

  it('names the player from a wait request too', () => {
    expect(after(WAIT)).toMatchObject({ player: 'p2', request: { requestType: 'wait' } })
  })

  it('names no player for a spectator or in a battle of four', () => {
    expect(after(JOIN, INTRO).player).toBeUndefined()
    expect(after(MOVE.replace('"id":"p2"', '"id":"p3"')).player).toBeUndefined()
  })

  it.each(['|request|', '|request|null'])('closes with %s', (line) => {
    const { player, request } = after(MOVE, line)
    expect({ player, request }).toEqual({ player: 'p2', request: undefined })
  })

  it.each(['|\n|t:|1700000010', '|win|Bob', '|tie'])(
    'closes when the battle moves on: %s',
    (on) => {
      const { player, request, choice, error } = after(MOVE, '|error|[Invalid choice] No', on)
      expect({ player, request, choice, error }).toEqual({ player: 'p2' })
    },
  )

  it('keeps the choice the server holds after a reload', () => {
    expect(after(JOIN, INTRO, MOVE, '|sentchoice|move 1').choice).toBe('move 1')
  })

  it('keeps the request open after a refused choice', () => {
    const { request, choice, error } = after(
      MOVE,
      '|sentchoice|move 1',
      '|error|[Invalid choice] No',
    )
    expect(request).toBeDefined()
    expect({ choice, error }).toEqual({ choice: undefined, error: '[Invalid choice] No' })
  })

  it('keeps the refusal beside the request that replaces the first', () => {
    const trapped = requestLine({ active: [{ moves: [], trapped: true }] })
    const { request, error } = after(MOVE, '|error|[Unavailable choice] Trapped', trapped)
    expect(request).toMatchObject({ active: [{ trapped: true }] })
    expect(error).toBe('[Unavailable choice] Trapped')
  })

  it('takes no other error of the room for a refused choice', () => {
    const { choice, error } = after(MOVE, '|sentchoice|move 1', '|error|No such command.')
    expect({ choice, error }).toEqual({ choice: 'move 1', error: undefined })
  })
})
