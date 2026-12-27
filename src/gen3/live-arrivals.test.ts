// The foes that the game's far table does not hold as Showdown shows them (#258): without Team
// Preview a foe the log has not shown yet, and with it one whose forme (the preview writes
// `Urshifu-*`, #251), shininess (#252) or nickname the preview hid. A MON brings each in, right
// before the part that shows it first.
import type { PokemonSet } from '@pkmn/sim'
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { Gen9Game, setOf } from './live-sim-testing'
import { decodeStream } from './stream/decode'
import { STREAM } from './stream/format'
import type { Instruction, StreamMon } from './stream/instructions'
import { speciesOf } from './tables/lookup'

const MOVES = ['Splash', 'Whirlwind', 'Tackle']
const set = (name: string) => setOf(name, MOVES)
const shinySet = (name: string) => ({ ...set(name), shiny: true })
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
function turn(game: Gen9Game, stream: LiveStream, p1: string, p2?: string): LivePart {
  game.choose(p1, p2)
  const part = nextPart(stream, scriptOf(game), request(game))
  if (part === undefined) throw new Error('no part')
  return part
}

type Mon = Extract<Instruction, { op: 'mon' }>

/** The instructions that `part` added to the stream, as the game decodes them. */
const added = ({ stream }: LivePart, before: LiveStream | undefined) =>
  decodeStream(stream.bytes).instructions.slice(before?.whole.length ?? 0)

const mons = (instructions: readonly Instruction[]): Mon[] =>
  instructions.filter((instruction): instruction is Mon => instruction.op === 'mon')

/** The slot, species, shininess and nickname of each MON that `part` added. */
const brought = (part: LivePart, before: LiveStream | undefined) =>
  mons(added(part, before)).map(({ side, slot, mon: { species, shiny, nickname } }) => ({
    side,
    slot,
    species,
    shiny,
    nickname,
  }))

const arrival = (slot: number, name: string, more: Partial<StreamMon> = {}) => ({
  side: 'far',
  slot,
  species: number(name),
  shiny: false,
  nickname: speciesOf(name).name,
  ...more,
})

const ops = (instructions: readonly Instruction[]) => instructions.map(({ op }) => op)

describe('a forme that Team Preview hid (#251)', () => {
  it('is the lead’s from the start on, so no MON brings it', () => {
    const { first } = begun([set(URSHIFU), set('Snorlax')])
    expect(brought(first, undefined)).toEqual([])
    expect(decodeStream(first.stream.bytes).parties.far[0]?.species).toBe(number(URSHIFU))
  })

  it('comes as a MON at the front of the part that brings it in, and once', () => {
    const { game, moves, first } = begun([set('Snorlax'), set(URSHIFU)])
    const second = turn(game, first.stream, moves, 'switch 2')
    expect(brought(second, first.stream)).toEqual([arrival(1, URSHIFU, { nickname: 'Urshifu' })])
    expect(ops(added(second, first.stream))[0]).toBe('mon')
    expect(ops(added(second, first.stream))).toContain('switchIn')
    // The table keeps what Team Preview listed, and the game holds no MON before its part.
    const tables = ({ stream }: LivePart) =>
      stream.bytes.slice(STREAM.trainersOffset, STREAM.tablesEnd)
    expect(tables(second)).toEqual(tables(first))
    const third = turn(game, second.stream, moves, 'switch 2')
    const fourth = turn(game, third.stream, moves, 'switch 2')
    expect([...brought(third, second.stream), ...brought(fourth, third.stream)]).toEqual([])
  })

  it('comes with the part that drags it in', () => {
    const { game, first } = begun([set('Snorlax'), set(URSHIFU)])
    const second = turn(game, first.stream, 'move 2', 'move 1')
    expect(brought(second, first.stream).map(({ slot }) => slot)).toEqual([1])
  })

  it('comes for both foes that come in at once', () => {
    const far = ['Snorlax', 'Blissey', URSHIFU, DUDUNSPARCE].map(set)
    const { game, moves, first } = begun(far, 'gen9doublescustomgame')
    const second = turn(game, first.stream, moves, 'switch 3, switch 4')
    // The right one comes in first, as the log has it.
    expect(brought(second, first.stream).map(({ slot, species }) => [slot, species])).toEqual([
      [3, number(DUDUNSPARCE)],
      [2, number(URSHIFU)],
    ])
  })
})

describe('a shiny or nicknamed foe, which Team Preview shows as any other (#252)', () => {
  it('is shiny from the start on as the lead, so no MON brings it', () => {
    const { first } = begun([shinySet('Snorlax'), set('Blissey')])
    expect(brought(first, undefined)).toEqual([])
    expect(decodeStream(first.stream.bytes).parties.far[0]?.shiny).toBe(true)
  })

  it('is shiny from the MON on that brings it in', () => {
    const { game, moves, first } = begun([set('Snorlax'), shinySet('Blissey')])
    const second = turn(game, first.stream, moves, 'switch 2')
    expect(brought(second, first.stream)).toEqual([arrival(1, 'Blissey', { shiny: true })])
  })

  it('shows its nickname from the MON on', () => {
    const { game, moves, first } = begun([set('Snorlax'), { ...set('Blissey'), name: 'Bertha' }])
    const second = turn(game, first.stream, moves, 'switch 2')
    expect(brought(second, first.stream)).toEqual([arrival(1, 'Blissey', { nickname: 'Bertha' })])
  })

  it('comes with its forme in one MON', () => {
    const { game, moves, first } = begun([set('Snorlax'), shinySet(URSHIFU)])
    const second = turn(game, first.stream, moves, 'switch 2')
    expect(brought(second, first.stream)).toEqual([
      arrival(1, URSHIFU, { shiny: true, nickname: 'Urshifu' }),
    ])
  })
})

// No Team Preview (#258): the far table holds the foes that are in at the start alone.
describe('a foe that the log had not shown', () => {
  /** A battle of Random Battles with these teams, past its first request. */
  function random(far: PokemonSet[]) {
    const near = [set('Mewtwo'), set('Blissey')]
    const game = new Gen9Game({ p1: near, p2: far }, 'gen9randombattle')
    return { game, first: beginLive(scriptOf(game), request(game)) }
  }

  it('comes as a MON before its SWITCH_IN, and no earlier part holds its name', () => {
    const { game, first } = random([set('Snorlax'), { ...set('Gengar'), name: 'Boo' }])
    const tables = decodeStream(first.stream.bytes)
    expect(tables.parties.far.slice(1)).toEqual([null, null, null, null, null])
    expect(JSON.stringify(first.stream.whole)).not.toMatch(/Boo|Gengar/)
    const second = turn(game, first.stream, 'move 1', 'switch 2')
    expect(brought(second, first.stream)).toEqual([arrival(1, 'Gengar', { nickname: 'Boo' })])
    expect(ops(added(second, first.stream))).toEqual(
      expect.arrayContaining(['mon', 'withdraw', 'switchIn']),
    )
    expect(ops(added(second, first.stream))[0]).toBe('mon')
  })

  it('brings Zoroark itself before the end of its disguise', () => {
    const zoroark = { ...set('Zoroark'), ability: 'Illusion' }
    const { game, first } = random([zoroark, set('Gengar'), set('Snorlax')])
    const second = turn(game, first.stream, 'move 3', 'move 1')
    const later = added(second, first.stream)
    expect(brought(second, first.stream).map(({ slot, species }) => [slot, species])).toEqual([
      [1, number('Zoroark')],
    ])
    expect(ops(later)).toContain('illusionOff')
    expect(ops(later).indexOf('mon')).toBeLessThan(ops(later).indexOf('illusionOff'))
  })
})
