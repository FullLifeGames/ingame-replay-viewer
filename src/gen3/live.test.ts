import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from '../live/battle'
import { buildBattleScript } from '../script/build'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { Gen9Game, setOf } from './live-sim-testing'
import { LiveChangedError } from './live-stop'
import { decodeStream } from './stream/decode'
import { encodeStream } from './stream/encode'
import { STREAM } from './stream/format'
import { speciesOf } from './tables/lookup'
import { translate } from './translate'

const MOVES = ['Splash', 'Psystrike']
const WAIT = { requestType: 'wait', rqid: 1, side: undefined } as unknown as Protocol.Request

const moveRequest = (game: Gen9Game): Protocol.MoveRequest => {
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('no move request is open')
  return request
}
const scriptOf = (game: Gen9Game) => buildBattleScript(game.live.p1.log, 'p1')

const newGame = () => {
  const game = new Gen9Game({
    p1: [setOf('Mewtwo', MOVES), setOf('Snorlax', MOVES)],
    p2: [setOf('Snorlax', MOVES), setOf('Gengar', MOVES, 1)],
  })
  game.choose('team 12', 'team 12')
  return game
}

// Scene: Mewtwo and Snorlax face Snorlax and a level-1 Gengar after Team Preview. Each turn both
// leads use Splash, so the battle grows by a turn's part at each request. The last case plays a
// battle of its own: Mewtwo's Psystrike ends it against a level-1 Gengar.
describe('the live stream of a battle (#192)', () => {
  const game = newGame()
  const first = beginLive(scriptOf(game), moveRequest(game))

  it('ends the first part with CHOOSE and decodes as a live stream', () => {
    const decoded = decodeStream(first.stream.bytes)
    expect(decoded.live).toBe(true)
    expect(decoded.instructions.at(-1)?.op).toBe('choose')
    expect(first.length).toBe(first.stream.bytes.length - STREAM.tablesEnd)
    expect(first.part.length).toBe(first.length)
  })

  const second = (() => {
    game.choose('move 1', 'move 1')
    return nextPart(first.stream, scriptOf(game), moveRequest(game))
  })()

  it('appends the next part after the bytes the game holds', () => {
    if (second === undefined) throw new Error('no second part')
    expect(
      Array.from(second.stream.bytes.slice(STREAM.tablesEnd, STREAM.tablesEnd + first.length)),
    ).toEqual(Array.from(first.stream.bytes.slice(STREAM.tablesEnd)))
    expect(second.part.length).toBe(second.length - first.length)
    expect(Array.from(second.part)).toEqual(
      Array.from(second.stream.bytes.slice(first.stream.bytes.length)),
    )
    expect(decodeStream(second.stream.bytes).instructions.at(-1)?.op).toBe('choose')
  })

  it('appends nothing at a wait with no new line, or with no request open', () => {
    if (second === undefined) throw new Error('no second part')
    expect(nextPart(second.stream, scriptOf(game), WAIT)).toBeUndefined()
    expect(nextPart(second.stream, scriptOf(game), undefined)).toBeUndefined()
  })

  it('stops by name on a held instruction the new translation changes', () => {
    if (second === undefined) throw new Error('no second part')
    const [one, ...rest] = second.stream.held
    const changed = { ...second.stream, held: [{ op: 'turn', number: 9 } as const, ...rest] }
    expect(one?.op).toBeDefined()
    game.choose('move 1', 'move 1')
    const run = () => nextPart(changed, scriptOf(game), moveRequest(game))
    expect(run).toThrow(LiveChangedError)
    expect(run).toThrow('The log changed instruction 1 (turn) after the game played it.')
  })

  it('stops by name when the log no longer holds an instruction', () => {
    if (second === undefined) throw new Error('no second part')
    const earlier = buildBattleScript(game.live.p1.log.split('|turn|2')[0] ?? '', 'p1')
    expect(() => nextPart(second.stream, earlier, moveRequest(game))).toThrow(/dropped/)
  })

  it('ends with the result’s END and no CHOOSE once the log holds a result', () => {
    const end = new Gen9Game({ p1: [setOf('Mewtwo', MOVES)], p2: [setOf('Gengar', MOVES, 1)] })
    end.choose('team 1', 'team 1')
    const start = beginLive(scriptOf(end), moveRequest(end))
    end.choose('move 2', 'move 1')
    const last = nextPart(start.stream, scriptOf(end), WAIT)
    const ops = decodeStream(last?.stream.bytes ?? new Uint8Array()).instructions
    expect(ops.at(-1)).toEqual({ op: 'end', outcome: 'nearWon' })
    expect(ops.filter(({ op }) => op === 'end')).toHaveLength(1)
    expect(ops.filter(({ op }) => op === 'choose')).toHaveLength(1)
    expect(last?.stream.ended).toBe(true)
    expect(nextPart(last?.stream ?? start.stream, scriptOf(end), WAIT)).toBeUndefined()
  })
})

/** The instructions `next` appends after the ones of `before`. */
const addedTo = (before: LiveStream, next: LivePart | undefined) =>
  decodeStream(next?.stream.bytes ?? new Uint8Array()).instructions.slice(before.whole.length)

// Scene: Mewtwo's Psystrike knocks out a level-1 Gengar, and the foe picks whom to send in while
// the player's request says to wait (#265).
describe('a part for a request that says to wait', () => {
  const game = new Gen9Game({
    p1: [setOf('Mewtwo', MOVES), setOf('Snorlax', MOVES)],
    p2: [setOf('Gengar', MOVES, 1), setOf('Snorlax', MOVES)],
  })
  game.choose('team 12', 'team 12')
  const first = beginLive(scriptOf(game), moveRequest(game)).stream
  game.choose('move 2', 'move 1')
  const wait = game.live.p1.request
  const held = nextPart(first, scriptOf(game), wait)

  it('ends with PART_END and holds the lines up to the decision', () => {
    expect(wait?.requestType).toBe('wait')
    const ops = addedTo(first, held).map(({ op }) => op)
    expect(ops).toContain('faint')
    expect(ops.at(-1)).toBe('partEnd')
    expect(ops).not.toContain('choose')
  })

  it('adds no second one at the same wait, sent again', () => {
    if (held === undefined) throw new Error('no held part')
    expect(nextPart(held.stream, scriptOf(game), wait)).toBeUndefined()
  })

  it('opens the menu after the answer with what the game holds unchanged', () => {
    if (held === undefined) throw new Error('no held part')
    const before = held.stream
    expect(game.offer('p2', 'switch 2')).toBe(true)
    const next = nextPart(before, scriptOf(game), moveRequest(game))
    const ops = addedTo(before, next).map(({ op }) => op)
    expect(ops).toContain('switchIn')
    expect(ops.at(-1)).toBe('choose')
    expect(next?.stream.held.slice(0, before.held.length)).toEqual(before.held)
  })
})

// Scene: the player opened the Bag at turn 1. The page says why a Showdown battle has none, and the
// same menu opens again; then the battle goes on.
describe('a line of the page before the menu (#193)', () => {
  const game = newGame()
  const [script, request] = [scriptOf(game), moveRequest(game)]
  const first = beginLive(script, request).stream
  const again = (line: string) => nextPart(first, script, request, { line })

  it('puts PRINT before the CHOOSE and keeps it out of the held instructions', () => {
    const part = again('No Bag here.')
    const added = addedTo(first, part)
    expect(added.map(({ op }) => op)).toEqual(['print', 'choose'])
    expect(added[0]).toEqual({ op: 'print', text: 'No Bag here.' })
    expect(part?.stream.held).toEqual(first.held)
    game.choose('move 1', 'move 1')
    const turn = nextPart(part?.stream ?? first, scriptOf(game), moveRequest(game))
    expect(addedTo(part?.stream ?? first, turn).at(-1)?.op).toBe('choose')
  })

  it('fits the line to the charset and splits one too long for a PRINT', () => {
    expect(addedTo(first, again('No Bag \u{1f392}'))[0]).toEqual({ op: 'print', text: 'No Bag ?' })
    const long = addedTo(first, again('a bag '.repeat(60).trim()))
    expect(long.map(({ op }) => op)).toEqual(['print', 'print', 'choose'])
  })

  it('opens the menu alone for an empty line', () => {
    expect(addedTo(first, again('')).map(({ op }) => op)).toEqual(['choose'])
  })
})

// Scene: the specs of the page play a format of their own and pass each message on, as the
// Showdown tab does.
describe('the battle of the specs (#193)', () => {
  const teams = { p1: [setOf('Mewtwo', MOVES)], p2: [setOf('Snorlax', MOVES)] }

  it('plays the format it is given', () => {
    expect(new Gen9Game(teams).live.p1.log).toContain('|tier|[Gen 9] Custom Game')
    expect(new Gen9Game(teams, 'gen9ou').live.p1.log).toContain('|tier|[Gen 9] OU')
  })

  it('rolls the same battle each time, and another one from another seed', () => {
    const twelveTurns = (seed?: ConstructorParameters<typeof Gen9Game>[2]) => {
      const bulky = () => [setOf('Blissey', ['Tackle'])]
      const game = new Gen9Game({ p1: bulky(), p2: bulky() }, 'gen9customgame', seed)
      game.choose('team 1', 'team 1')
      for (let turn = 1; turn <= 12; turn += 1) game.choose('move 1', 'move 1')
      return game.live.p1.log.replace(/^\|t:\|.*$/gm, '')
    }
    expect(twelveTurns()).toContain('|-damage|')
    expect(twelveTurns()).toBe(twelveTurns())
    expect(twelveTurns('2,2,3,4')).not.toBe(twelveTurns())
  })

  it('keeps the messages that rebuild the battle, each request with an ID of its own', () => {
    const game = new Gen9Game(teams)
    const lead = game.live.p1.request?.rqid
    game.choose('team 1', 'team 1')
    expect(game.messages.p1.reduce(receive, NO_BATTLE)).toEqual(game.live.p1)
    expect(lead).toBeGreaterThan(0)
    expect(moveRequest(game).rqid).toBeGreaterThan(lead ?? 0)
  })

  it('passes a refused choice on to the player', () => {
    const game = new Gen9Game(teams)
    game.choose('team 1', 'team 1')
    expect(game.offer('p1', 'move 4')).toBe(false)
    expect(game.live.p1.error).toContain('[Invalid choice]')
    expect(() => {
      game.choose('move 4')
    }).toThrow(/refused/)
  })
})

// Scene: Mewtwo and Snorlax lead a double. The player picked for Mewtwo, and the game asks Snorlax
// while the log stands as it did.
describe('the second menu of a request (#251)', () => {
  const team = () => [setOf('Mewtwo', MOVES), setOf('Snorlax', MOVES)]
  const game = new Gen9Game({ p1: team(), p2: team() }, 'gen9doublescustomgame')
  game.choose('team 12', 'team 12')
  const [script, request] = [scriptOf(game), moveRequest(game)]
  const first = beginLive(script, request).stream
  const picks = [{ kind: 'move', slot: 0 }] as const
  const second = nextPart(first, script, request, { picks })

  it('holds its CHOOSE alone', () => {
    expect(addedTo(first, second)).toMatchObject([{ op: 'choose', position: 'nearRight' }])
  })

  it('does not translate the same script again', () => {
    expect(second?.stream.held).toBe(first.held)
    expect(second?.fallbacks).toEqual(beginLive(script, request).fallbacks)
  })

  it('translates a script that is another object, and holds the same', () => {
    const again = nextPart(first, scriptOf(game), request, { picks })
    expect(again?.stream.held).not.toBe(first.held)
    expect(again?.stream.bytes).toEqual(second?.stream.bytes)
  })
})

// Scene: a Gen 9 OU battle with the whole team, where Scizor leads from Team Preview's second
// place and switches out. The stream is the one that the translation's party indexes give.
describe('the party slots of a single with the whole team (#251)', () => {
  const six = ['Blissey', 'Scizor', 'Snorlax', 'Gengar', 'Garchomp', 'Lucario']
  const team = () => six.map((name) => setOf(name, MOVES))
  const game = new Gen9Game({ p1: team(), p2: team() }, 'gen9ou')
  game.choose('team 213456', 'team 123456')
  let stream = beginLive(scriptOf(game), moveRequest(game)).stream
  for (const choice of ['switch 3', 'move 1', 'switch 2']) {
    game.choose(choice, 'move 1')
    stream = nextPart(stream, scriptOf(game), moveRequest(game))?.stream ?? stream
  }

  it('writes the bytes that no map would change', () => {
    const { tables, nearMaxHp } = stream.start
    const script = scriptOf(game)
    const plain = translate(script, { nearMaxHp, live: true }).instructions
    expect(stream.held).toEqual(plain.map(({ instruction }) => instruction))
    const whole = encodeStream({ ...tables, instructions: stream.whole })
    expect(stream.bytes).toEqual(whole)
    const near = tables.parties.near.map((mon) => mon?.species)
    expect(near).toEqual(six.map((name) => speciesOf(name).number))
    expect(stream.start.brought).toEqual([0, 1, 2, 3, 4, 5])
  })
})
