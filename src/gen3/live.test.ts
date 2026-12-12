import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { beginLive, nextPart } from './live'
import { Gen9Game, setOf } from './live-sim-testing'
import { LiveChangedError } from './live-stop'
import { decodeStream } from './stream/decode'
import { STREAM } from './stream/format'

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

  it('appends nothing when the request opens no menu', () => {
    if (second === undefined) throw new Error('no second part')
    expect(nextPart(second.stream, scriptOf(game), WAIT)).toBeUndefined()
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
