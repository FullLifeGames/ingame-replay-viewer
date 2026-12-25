// A foe's forme that Team Preview hid (#251): the preview writes `Urshifu-*`, so the far table
// starts with the base species, and the part that brings the Pokémon in carries the species of the
// forme it shows. The game reads the table at each switch-in.
import type { PokemonSet } from '@pkmn/sim'
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { Gen9Game, setOf } from './live-sim-testing'
import { decodeStream } from './stream/decode'
import { speciesOf } from './tables/lookup'

const MOVES = ['Splash', 'Whirlwind']
const set = (name: string) => setOf(name, MOVES)
const URSHIFU = 'Urshifu-Rapid-Strike'
const DUDUNSPARCE = 'Dudunsparce-Three-Segment'

const number = (name: string) => speciesOf(name).number

const request = (game: Gen9Game): Protocol.MoveRequest => {
  const open = game.live.p1.request
  if (open?.requestType !== 'move') throw new Error('no move request is open')
  return open
}
const scriptOf = (game: Gen9Game) => buildBattleScript(game.live.p1.log, 'p1')

/** A battle past Team Preview, with its stream's first part. */
function begun(far: PokemonSet[], format = 'gen9customgame') {
  const doubles = format !== 'gen9customgame'
  const near = [set('Snorlax'), set('Blissey')]
  const game = new Gen9Game({ p1: near, p2: far }, format)
  const team = `team ${far.map((_, at) => String(at + 1)).join('')}`
  game.choose('team 12', team)
  const moves = doubles ? 'move 1, move 1' : 'move 1'
  return { game, moves, first: beginLive(scriptOf(game), request(game)) }
}

/** The part after a turn in which the foe picks `p2`. */
function turn(game: Gen9Game, stream: LiveStream, p1: string, p2: string): LivePart {
  game.choose(p1, p2)
  const part = nextPart(stream, scriptOf(game), request(game))
  if (part === undefined) throw new Error('no part')
  return part
}

const farSpecies = ({ stream }: LivePart) =>
  decodeStream(stream.bytes).parties.far.flatMap((mon) => (mon === null ? [] : [mon.species]))

describe('a forme that Team Preview hid (#251)', () => {
  it('is the lead’s from the start on, so no part corrects it', () => {
    const { first } = begun([set(URSHIFU), set('Snorlax')])
    expect(farSpecies(first)).toEqual([number(URSHIFU), number('Snorlax')])
    expect(first.species).toEqual([])
  })

  it('goes with the part that brings it in, into the table and the bytes, and once', () => {
    const { game, moves, first } = begun([set('Snorlax'), set(URSHIFU)])
    expect(farSpecies(first)).toEqual([number('Snorlax'), number('Urshifu')])
    const second = turn(game, first.stream, moves, 'switch 2')
    expect(second.species).toEqual([{ slot: 1, species: number(URSHIFU) }])
    expect(farSpecies(second)).toEqual([number('Snorlax'), number(URSHIFU)])
    // The part holds instructions alone: the table's bytes go their own way.
    expect(second.part).toEqual(second.stream.bytes.slice(first.stream.bytes.length))
    const third = turn(game, second.stream, moves, 'switch 2')
    const fourth = turn(game, third.stream, moves, 'switch 2')
    expect([third.species, fourth.species]).toEqual([[], []])
    expect(farSpecies(fourth)).toEqual([number('Snorlax'), number(URSHIFU)])
  })

  it('goes with the part that drags it in', () => {
    const { game, first } = begun([set('Snorlax'), set(URSHIFU)])
    const second = turn(game, first.stream, 'move 2', 'move 1')
    expect(second.species).toEqual([{ slot: 1, species: number(URSHIFU) }])
  })

  it('goes for both foes that come in at once', () => {
    const far = ['Snorlax', 'Blissey', URSHIFU, DUDUNSPARCE].map(set)
    const { game, moves, first } = begun(far, 'gen9doublescustomgame')
    const second = turn(game, first.stream, moves, 'switch 3, switch 4')
    expect(second.species).toEqual([
      { slot: 2, species: number(URSHIFU) },
      { slot: 3, species: number(DUDUNSPARCE) },
    ])
  })

  it('stays as the game holds it for a Pokémon it showed already', () => {
    const { game, moves, first } = begun([set(URSHIFU), set('Snorlax')])
    const [, other] = first.stream.far
    const lead = { ...first.stream.far[0], species: number('Urshifu') }
    const far = [lead, other, ...first.stream.far.slice(2)] as LiveStream['far']
    const second = turn(game, { ...first.stream, far }, moves, 'move 1')
    expect(second.species).toEqual([])
  })
})
