import { createSign, createVerify, generateKeyPairSync } from 'node:crypto'

import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it, vi } from 'vitest'

import { NO_BATTLE, receive } from '../src/live/battle.ts'
import { KNOWN, member, requestLine, TEAM } from '../src/live/testing.ts'
import { pickChoice, seededRandom, startOpponent } from './live-opponent.ts'
import type { OpponentOptions } from './live-opponent.ts'
import { foeTeam, packedTeams } from './live-teams.ts'

const ROOM = 'battle-gen5randombattle-1000000001'
const MOVES = KNOWN.map((id) => ({ move: id, id, pp: 10, maxpp: 10, target: 'normal' }))
const TURN = { active: [{ moves: MOVES }] }

function requestOf(fields: object, team: readonly object[] = TEAM): Protocol.Request {
  const { request } = receive(NO_BATTLE, requestLine(fields, team))
  if (request === undefined) throw new Error('no request is open')
  return request
}

/** Every choice of `count` picks with the seed. */
const picks = (request: Protocol.Request, seed: number, count = 200): (string | undefined)[] => {
  const random = seededRandom(seed)
  return Array.from({ length: count }, () => pickChoice(request, random))
}

describe('the random player’s picks', () => {
  it('answers each open request with a choice the request allows', () => {
    const turn = new Set(picks(requestOf(TURN), 1))
    expect([...turn].sort()).toEqual(['move 1|7', 'move 2|7', 'move 3|7', 'move 4|7', 'switch 3|7'])
    const forced = new Set(picks(requestOf({ forceSwitch: [true] }), 2))
    expect([...forced]).toEqual(['switch 3|7'])
    expect(new Set(picks(requestOf({ wait: true }), 3))).toEqual(new Set([undefined]))
    const disabled = MOVES.map((move) => ({ ...move, disabled: move.id !== 'splash' }))
    expect(new Set(picks(requestOf({ active: [{ moves: disabled, trapped: true }] }), 4))).toEqual(
      new Set(['move 4|7']),
    )
  })

  // Scene: Pawmot uses Revival Blessing with Skarmory fainted and Zapdos on the bench.
  it('picks a fainted Pokémon to revive', () => {
    const team = [
      member('Pawmot', { active: true, reviving: true }),
      member('Skarmory', { condition: '0 fnt' }),
      member('Zapdos'),
    ]
    expect(new Set(picks(requestOf({ forceSwitch: [true] }, team), 2))).toEqual(
      new Set(['switch 2|7']),
    )
  })

  it('falls back to the server’s own pick when no pick passes', () => {
    const fainted = [
      member('Dragonite', { active: true }),
      member('Skarmory', { condition: '0 fnt' }),
    ]
    const request = requestOf({ forceSwitch: [true] }, fainted)
    expect(pickChoice(request, seededRandom(5))).toBe('default|7')
  })

  it('terastallizes at random only when the request offers it', () => {
    const offered = requestOf({ active: [{ moves: MOVES, canTerastallize: 'Fire' }] })
    const chosen = new Set(picks(offered, 3, 300))
    expect([...chosen].some((choice) => choice?.includes(' terastallize|'))).toBe(true)
    expect([...chosen].some((choice) => /^move \d\|/.test(choice ?? ''))).toBe(true)
    const choices = [...picks(requestOf(TURN), 3, 300)].filter((c) => c?.includes('terastallize'))
    expect(choices).toEqual([])
  })

  it('draws no number for a Tera a request does not offer: Gen 5’s picks stay as they were', () => {
    const request = requestOf(TURN)
    const random = seededRandom(12)
    const mirror = seededRandom(12)
    pickChoice(request, random)
    const below = (count: number) => Math.floor(mirror() * count)
    // A request of the Gen 5 kind draws one number for the kind and one for the slot.
    if (mirror() < 0.8) below(4)
    else below(request.side?.pokemon.length ?? 0)
    expect(random()).toBe(mirror())
  })

  // Scene: the practice battle's double asks the random player for both of its places.
  it('answers a double for both places with a choice the relay takes', () => {
    const team = [
      member('Dragonite', { active: true, moves: KNOWN }),
      member('Skarmory', { active: true, moves: KNOWN }),
      member('Zapdos'),
      member('Heatran'),
    ]
    const move = (id: string, target: string) => ({ move: id, id, pp: 8, maxpp: 8, target })
    const moves = [
      move('outrage', 'randomNormal'),
      move('surf', 'allAdjacent'),
      move('thunder', 'any'),
    ]
    const turn = requestOf({ active: [{ moves }, { moves }] }, team)
    const forced = requestOf(
      { forceSwitch: [true, true] },
      team.map((one) => ({
        ...one,
        active: false,
        condition:
          one.ident.includes('Zapdos') || one.ident.includes('Heatran') ? '300/300' : '0 fnt',
      })),
    )
    const chosen = new Set(picks(turn, 21, 100))
    expect(chosen.size).toBeGreaterThan(5)
    for (const choice of chosen)
      expect(choice).toMatch(
        /^(move \d( -?\d)?|switch \d|pass), (move \d( -?\d)?|switch \d|pass)\|7$/,
      )
    expect(new Set(picks(forced, 22, 20))).toEqual(
      new Set(['switch 3, switch 4|7', 'switch 4, switch 3|7']),
    )
    expect(picks(turn, 21, 40)).toEqual(picks(turn, 21, 40))
  })

  it('gives the same picks for the same seed', () => {
    const request = requestOf(TURN)
    expect(picks(request, 9, 50)).toEqual(picks(request, 9, 50))
    expect(picks(request, 9, 50)).not.toEqual(picks(request, 10, 50))
  })
})

/** The random player over a socket of the spec: the frames it gets, and what it sends. */
function opponentOnFrames(options: Partial<OpponentOptions> = {}) {
  const sent: string[] = []
  const urls: string[] = []
  const ends: string[] = []
  let deliver: (frame: string) => void = () => undefined
  let closed = false
  const opponent = startOpponent({
    port: 5190,
    seed: 1,
    onEnd: (room) => ends.push(room),
    ...options,
    connect: (url, onFrame) => {
      urls.push(url)
      deliver = onFrame
      return {
        send: (data) => sent.push(data),
        close: () => {
          closed = true
        },
      }
    },
  })
  const frame = (text: string) => {
    deliver(text)
  }
  return { opponent, sent, urls, ends, frame, isClosed: () => closed }
}

const inRoom = (text: string) => `>${ROOM}\n${text}`

describe('the random player on the server', () => {
  it('names itself as a guest and accepts a challenge', async () => {
    const { opponent, sent, urls, frame } = opponentOnFrames()
    expect(urls).toEqual(['ws://127.0.0.1:5190/showdown/websocket'])
    frame('|challstr|4|abc')
    expect(sent).toEqual(['|/trn Practice Foe,0,'])
    frame('|updateuser| Practice Foe|1|1|{}')
    await opponent.named
    frame('|pm| Alice| Bob|/challenge gen5randombattle||||')
    frame('|pm| Practice Foe| Alice|/challenge gen5randombattle||||')
    frame('|pm| Alice| Practice Foe|/challenge|')
    expect(sent).toHaveLength(1)
    frame('|pm| Alice| Practice Foe|/challenge gen5randombattle|gen5randombattle|||')
    expect(sent.slice(1)).toEqual(['|/utm null', '|/accept Alice'])
  })

  it('asks for its team by the challenge’s format and declines a format with none', () => {
    const asked: string[] = []
    const { sent, frame } = opponentOnFrames({
      team: (format) => {
        asked.push(format)
        return format === 'gen9ou' ? 'Kingambit|||-|kowtowcleave|||||||' : undefined
      },
    })
    frame('|challstr|4|abc')
    frame('|pm| Alice| Practice Foe|/challenge gen9ou|gen9ou|||')
    frame('|pm| Carol| Practice Foe|/challenge gen7ou|gen7ou|||')
    expect(asked).toEqual(['gen9ou', 'gen7ou'])
    expect(sent.slice(1)).toEqual([
      '|/utm Kingambit|||-|kowtowcleave|||||||',
      '|/accept Alice',
      '|/reject Carol',
    ])
  })

  // Scene: the sample teams answer a team format, and a random one takes none (#258, D12).
  it('accepts a random format with no team and declines a team format it has none for', () => {
    const teams = packedTeams()
    const { sent, frame } = opponentOnFrames({ team: (format) => foeTeam(teams, format)?.team })
    frame('|challstr|4|abc')
    frame('|pm| Alice| Practice Foe|/challenge gen9randombattle|gen9randombattle|||')
    frame('|pm| Carol| Practice Foe|/challenge gen7ou|gen7ou|||')
    expect(sent.slice(1)).toEqual(['|/utm null', '|/accept Alice', '|/reject Carol'])
  })

  it('takes its team into a challenge of a format with teams', () => {
    const teams = ['Starmie|||-|hydropump|||||||', 'Tyranitar|||-|pursuit|||||||']
    let next = 0
    const { sent, frame } = opponentOnFrames({ team: () => teams[next] ?? '' })
    frame('|challstr|4|abc')
    frame('|pm| Alice| Practice Foe|/challenge gen5ou|gen5ou|||')
    next = 1
    frame('|pm| Carol| Practice Foe|/challenge gen5ou|gen5ou|||')
    expect(sent.slice(1)).toEqual([
      `|/utm ${teams[0] ?? ''}`,
      '|/accept Alice',
      `|/utm ${teams[1] ?? ''}`,
      '|/accept Carol',
    ])
  })

  // The server's own check of a name's token (server/users.ts, validateToken, at the pin): five
  // fields, the connection's challenge, the name's ID, a time within a day, and the signature.
  it('signs its name with the run’s key, so the server lets it chat in a battle', async () => {
    const run = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const { opponent, sent, frame } = opponentOnFrames({ signInKey: run.privateKey })
    frame('|challstr|4|0a1b2c3d')
    expect(sent).toHaveLength(1)
    const [, data = '', signature = ''] = /^\|\/trn Practice Foe,1,([^;]*);([0-9a-f]+)$/.exec(
      sent[0] ?? '',
    ) ?? ['', '', '']
    const [challenge, id, userType, date, host, ...rest] = data.split(',')
    expect({ challenge, id, userType, host, rest }).toEqual({
      challenge: '0a1b2c3d',
      id: 'practicefoe',
      userType: '2',
      host: 'localhost',
      rest: [],
    })
    expect(Math.abs(Number(date) - Date.now() / 1000)).toBeLessThan(60)
    const verifies = (key: typeof run.publicKey) =>
      createVerify('RSA-SHA256')
        .update(data)
        .verify(key.export({ type: 'spki', format: 'pem' }), signature, 'hex')
    expect(verifies(run.publicKey)).toBe(true)
    expect(verifies(other.publicKey)).toBe(false)
    frame('|updateuser| Practice Foe|1|1|{}')
    await opponent.named
  })

  // The line as the player built it before the signing moved to scripts/live-login.ts (#185): the
  // signature of PKCS #1 v1.5 is the same for the same key and data, so the line is too.
  it('keeps its signed name line byte for byte for a fixed key and date', () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 8, 12, 0, 0, 750) })
    try {
      const { sent, frame } = opponentOnFrames({ signInKey: privateKey })
      frame('|challstr|4|0a1b2c3d')
      const data = '0a1b2c3d,practicefoe,2,1796731200,localhost'
      const signature = createSign('RSA-SHA256').update(data).sign(privateKey, 'hex')
      expect(sent).toEqual([`|/trn Practice Foe,1,${data};${signature}`])
    } finally {
      vi.useRealTimers()
    }
  })

  it('answers each request in its room once, and the server’s refusal with its own pick', () => {
    const { sent, frame } = opponentOnFrames()
    frame(inRoom('|init|battle\n|title|Alice vs. Practice Foe\n|j|☆Alice'))
    frame(inRoom(requestLine(TURN)))
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatch(new RegExp(`^${ROOM}\\|/choose (?:move [1-4]|switch 3)\\|7$`))
    frame(inRoom('|c|☆Alice|hi'))
    expect(sent).toHaveLength(1)
    frame(inRoom('|error|[Unavailable choice] Can’t move'))
    expect(sent.slice(1)).toEqual([`${ROOM}|/choose default|7`])
    frame(inRoom(requestLine({ wait: true })))
    expect(sent).toHaveLength(2)
  })

  it('leaves the room at the end and says so', () => {
    const { sent, ends, frame } = opponentOnFrames()
    frame(inRoom('|init|battle\n|title|Alice vs. Practice Foe'))
    frame(inRoom('|\n|win|Alice'))
    expect(sent).toEqual([`${ROOM}|/leave`])
    expect(ends).toEqual([ROOM])
  })

  it('says chat in a room, and a command only as text', () => {
    const { opponent, sent, isClosed } = opponentOnFrames()
    opponent.say(ROOM, 'good luck')
    opponent.say(ROOM, '/forfeit')
    expect(sent).toEqual([`${ROOM}|good luck`, `${ROOM}|//forfeit`])
    opponent.stop()
    expect(isClosed()).toBe(true)
  })
})
