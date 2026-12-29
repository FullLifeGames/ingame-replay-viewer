// The player's own party as the game's menus show it (#258): ITEM and SET for each member before
// the first menu, and SET again for a member whose record a later request changes.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { LiveScripts } from './live-script'
import { Gen9Game, setOf } from './live-sim-testing'
import { decodeStream } from './stream/decode'
import type { Instruction } from './stream/instructions'
import { itemOf, moveOf } from './tables/lookup'

const request = (game: Gen9Game): Protocol.MoveRequest => {
  const open = game.live.p1.request
  if (open?.requestType !== 'move') throw new Error('no move request is open')
  return open
}
const scriptOf = (game: Gen9Game) => buildBattleScript(game.live.p1.log, 'p1')

function begun(preview = 'team 12') {
  const near = [
    setOf('Mewtwo', ['Splash', 'Psystrike']),
    { ...setOf('Snorlax', ['Splash', 'Return', 'Sketch']), item: 'Leftovers' },
  ]
  const far = [setOf('Chansey', ['Splash'])]
  const game = new Gen9Game({ p1: near, p2: far }, 'gen9customgame')
  game.choose(preview, 'team 1')
  return { game, first: beginLive(scriptOf(game), request(game)) }
}

/** The instructions that `part` added, as the game decodes them. */
const added = ({ stream }: LivePart, before?: LiveStream): Instruction[] =>
  decodeStream(stream.bytes).instructions.slice(before?.whole.length ?? 0)

const own = (instructions: readonly Instruction[]) =>
  instructions.filter(({ op }) => op === 'item' || op === 'set')

const place = (name: string, pp: number, maxPp = pp) => ({ move: moveOf(name).number, pp, maxPp })
const EMPTY = { move: 0, pp: 0, maxPp: 0 }

describe('the player’s party in a live battle (#258)', () => {
  it('holds ITEM and SET for each member at the end of the first part, before its CHOOSE', () => {
    const { game, first } = begun()
    const stats = request(game).side.pokemon.map((mon) => mon.stats)
    const instructions = added(first)

    expect(instructions.slice(-5).map(({ op }) => op)).toEqual([
      'item',
      'set',
      'item',
      'set',
      'choose',
    ])
    expect(own(instructions)).toEqual([
      { op: 'item', side: 'near', slot: 0, item: 0 },
      {
        op: 'set',
        side: 'near',
        slot: 0,
        stats: stats[0],
        moves: [place('Splash', 64), place('Psystrike', 16), EMPTY, EMPTY],
      },
      { op: 'item', side: 'near', slot: 1, item: itemOf('Leftovers').number },
      {
        op: 'set',
        side: 'near',
        slot: 1,
        stats: stats[1],
        // Sketch takes no PP Up, and the request names Return with its power.
        moves: [place('Splash', 64), place('Return', 32), place('Sketch', 1), EMPTY],
      },
    ])
  })

  // Roost has 10 PP in Gen 8 and 5 in Gen 9 (#259). The request holds the PP of the Pokémon that is
  // out alone, so the benched one's come from the generation's dex.
  it.each([
    ['gen8customgame', 16],
    ['gen9customgame', 8],
  ])('gives a benched Roost the most PP of the generation in %s', (format, most) => {
    const near = [setOf('Mewtwo', ['Splash']), setOf('Corviknight', ['Roost'])]
    const game = new Gen9Game({ p1: near, p2: [setOf('Chansey', ['Splash'])] }, format)
    game.choose('team 12', 'team 1')
    const sets = added(beginLive(scriptOf(game), request(game))).flatMap((one) =>
      one.op === 'set' ? [one] : [],
    )
    expect(sets[1]?.moves[0]).toEqual(place('Roost', most))
  })

  it('names a slot of the game’s party, whichever member leads', () => {
    const { first } = begun('team 21')
    const sets = added(first).flatMap((one) => (one.op === 'set' ? [one] : []))
    const lead = sets.find(({ moves }) => moves[1]?.move === moveOf('Return').number)
    expect(lead?.slot).toBe(1)
  })

  it('gives a member whose PP a move spent one new SET, and no ITEM', () => {
    const { game, first } = begun()
    game.choose('move 1', 'move 1')
    const second = nextPart(first.stream, scriptOf(game), request(game))
    if (second === undefined) throw new Error('no second part')

    expect(own(added(second, first.stream))).toEqual([
      expect.objectContaining({
        op: 'set',
        slot: 0,
        moves: [place('Splash', 63, 64), place('Psystrike', 16), EMPTY, EMPTY],
      }),
    ])
    expect(added(second, first.stream).at(-1)?.op).toBe('choose')
  })

  // Showdown's request shows PP for the Pokémon in place alone: the U-turn's is in the log (#271).
  it('gives a U-turn’s user its own PP once it is on the bench', () => {
    const near = [setOf('Scizor', ['U-turn']), setOf('Snorlax', ['Splash'])]
    const game = new Gen9Game({ p1: near, p2: [setOf('Chansey', ['Splash'])] })
    game.choose('team 12', 'team 1')
    const scripts = new LiveScripts()
    const scriptNow = () => {
      const script = scripts.at(game.live.p1)
      if (script === undefined) throw new Error('no script')
      return script
    }
    const first = beginLive(scriptNow(), request(game))
    game.choose('move 1', 'move 1')
    game.choose('switch 2')
    const second = nextPart(first.stream, scriptNow(), request(game))
    if (second === undefined) throw new Error('no second part')

    expect(own(added(second, first.stream))).toContainEqual(
      expect.objectContaining({ slot: 0, moves: [place('U-turn', 31, 32), EMPTY, EMPTY, EMPTY] }),
    )
  })

  it('sends none where the records stand as they were', () => {
    const { game, first } = begun()
    const again = nextPart(first.stream, scriptOf(game), request(game), { line: 'Again.' })
    if (again === undefined) throw new Error('no part')
    expect(own(added(again, first.stream))).toEqual([])
  })
})

// TR01 and Paleo Wave are content that the expansion lacks.
describe('an item or a move of the player’s party that the game lacks (#258)', () => {
  function begunWith() {
    const holder = { ...setOf('Snorlax', ['Splash', 'Paleo Wave']), item: 'TR01' }
    const near = [holder, { ...setOf('Mewtwo', ['Splash']), item: 'TR01' }]
    const far = [setOf('Chansey', ['Splash', 'Knock Off'])]
    const game = new Gen9Game({ p1: near, p2: far }, 'gen9customgame')
    game.choose('team 12', 'team 1')
    return { game, first: beginLive(scriptOf(game), request(game)) }
  }

  const gaps = ({ fallbacks }: LivePart) =>
    fallbacks
      .filter(({ kind }) => kind === 'item' || kind === 'move')
      .map(({ line, kind }) => ({ kind, named: line > 0 }))

  it('is listed once from the party’s records, before the log names it', () => {
    expect(gaps(begunWith().first)).toEqual([
      { kind: 'move', named: false },
      { kind: 'item', named: false },
    ])
  })

  it('is listed once, by the log’s line, when the log names it later', () => {
    const { game, first } = begunWith()
    game.choose('move 2', 'move 2')
    const second = nextPart(first.stream, scriptOf(game), request(game))
    if (second === undefined) throw new Error('no second part')
    expect(gaps(second)).toEqual([
      { kind: 'item', named: true },
      { kind: 'move', named: true },
    ])
  })
})
