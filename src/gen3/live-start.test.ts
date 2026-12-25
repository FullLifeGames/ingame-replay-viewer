import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { HP_SCALE } from '../script/hp-scale'
import type { Player } from '../script/types'
import { Gen3Error } from './errors'
import { beginLive } from './live'
import { liveStart } from './live-start'
import { Gen9Game, setOf } from './live-sim-testing'
import { LiveStartError } from './live-stop'
import { speciesOf } from './tables/lookup'

const MOVES = ['Splash', 'U-turn']

/** Scizor has a nickname, is shiny, female and level 50: what Team Preview does not show. */
const mine = () => [
  setOf('Blissey', MOVES),
  { ...setOf('Scizor', MOVES, 50), name: 'Shears', shiny: true, gender: 'F' },
  setOf('Snorlax', MOVES),
]

const moveRequest = (game: Gen9Game): Protocol.MoveRequest => {
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('no move request is open')
  return request
}

// Scene: Team Preview lists Blissey, Scizor and Snorlax of the near side and Mewtwo and Gengar of
// the foe; Scizor leads. Before turn 1 the log shows neither Shears' nickname, shininess and level
// nor any real HP. The request holds them all.
describe('the start of a live battle in Emerald (#192)', () => {
  const game = new Gen9Game({ p1: mine(), p2: [setOf('Mewtwo', MOVES), setOf('Gengar', MOVES)] })
  game.choose('team 213', 'team 12')
  const request = moveRequest(game)
  const script = buildBattleScript(game.live.p1.log, 'p1')
  const start = liveStart(script, request)
  const realHp = (name: string) =>
    request.side.pokemon.find(({ speciesForme }) => speciesForme === name)?.maxhp ?? 0

  it('fills near slot s with team member s from the request, by base species', () => {
    const { near } = start.tables.parties
    expect(near.map((mon) => mon?.species)).toEqual([
      speciesOf('Blissey').number,
      speciesOf('Scizor').number,
      speciesOf('Snorlax').number,
      undefined,
      undefined,
      undefined,
    ])
    expect(near[1]).toMatchObject({ level: 50, gender: 'female', shiny: true, nickname: 'Shears' })
    expect(near[0]).toMatchObject({ level: 100, shiny: false, nickname: 'Blissey' })
    expect(start.order).toEqual([1, 0, 2])
  })

  it('gives the near side its real maximum HP by team index, the far side 100', () => {
    const { near, far } = start.tables.parties
    expect(near.map((mon) => mon?.maxHp)).toEqual([
      realHp('Blissey'),
      realHp('Scizor'),
      realHp('Snorlax'),
      undefined,
      undefined,
      undefined,
    ])
    expect(start.nearMaxHp).toEqual([realHp('Blissey'), realHp('Scizor'), realHp('Snorlax')])
    expect(realHp('Scizor')).toBeGreaterThan(HP_SCALE)
    expect(far.flatMap((mon) => (mon === null ? [] : [mon.maxHp]))).toEqual([HP_SCALE, HP_SCALE])
  })

  it('takes the far party as Team Preview gives it, and makes the stream live, with its HP numbers', () => {
    const { far } = start.tables.parties
    expect(far.map((mon) => mon?.species)).toEqual([
      speciesOf('Mewtwo').number,
      speciesOf('Gengar').number,
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect(far[0]).toMatchObject({ shiny: false, nickname: 'Mewtwo' })
    expect(start.tables.live).toBe(true)
    expect(start.tables.hpNumbers).toBe(true)
    expect(start.tables.battleType).toBe('single')
  })

  it('refuses a request before turn 1 and a battle past it, each by name', () => {
    const before = buildBattleScript(game.live.p1.log.split('|turn|1')[0] ?? '', 'p1')
    expect(() => liveStart(before, request)).toThrow(LiveStartError)
    expect(() => liveStart(before, request)).toThrow(/before turn 1/)
    const past = new Gen9Game({ p1: mine(), p2: [setOf('Mewtwo', MOVES), setOf('Gengar', MOVES)] })
    past.choose('team 213', 'team 12')
    past.choose('move 1', 'move 1')
    expect(() => liveStart(buildBattleScript(past.live.p1.log, 'p1'), moveRequest(past))).toThrow(
      /turn 2/,
    )
  })

  it('stops by name on a request member the log’s team lacks', () => {
    const other = { ...request.side.pokemon[0], speciesForme: 'Pikachu' }
    const strange = { ...request, side: { ...request.side, pokemon: [other] } }
    expect(() => liveStart(script, strange as Protocol.MoveRequest)).toThrow(Gen3Error)
  })
})

// Scene: a VGC side brings Scizor, Snorlax, Gengar and Garchomp of six, and leaves Blissey and
// Lucario out.
describe('the start of a double (#251)', () => {
  const six = ['Blissey', 'Scizor', 'Snorlax', 'Gengar', 'Lucario', 'Garchomp']
  const teams = () => six.map((name) => setOf(name, MOVES))
  const game = new Gen9Game({ p1: teams(), p2: teams() }, 'gen9vgc2025regi')
  game.choose('team 6234', 'team 1234')
  const start = liveStart(buildBattleScript(game.live.p1.log, 'p1'), moveRequest(game))

  it('takes a double, with its stream’s battle type', () => {
    expect(start.tables.battleType).toBe('double')
  })

  it('holds the brought four without holes, in ascending team index', () => {
    expect(start.order).toEqual([5, 1, 2, 3])
    expect(start.brought).toEqual([1, 2, 3, 5])
    expect(start.tables.parties.near.map((mon) => mon?.species)).toEqual([
      ...['Scizor', 'Snorlax', 'Gengar', 'Garchomp'].map((name) => speciesOf(name).number),
      undefined,
      undefined,
    ])
  })

  it('keeps the maximum HP by team index, which the translation reads', () => {
    const [front] = moveRequest(game).side.pokemon
    expect(start.nearMaxHp[5]).toBe(front?.maxhp)
    expect(start.nearMaxHp[0]).toBe(HP_SCALE)
  })

  // Scene: the foe's Intimidate sets off the Eject Pack of a lead, which goes back before turn 1.
  it.each(['p1', 'p2'] as const)('takes a double whose lead left before turn 1 (%s)', (player) => {
    const [first, ...others] = six.slice(0, 4).map((name) => setOf(name, MOVES))
    const leaving = [{ ...first, item: 'Eject Pack' }, ...others] as PokemonSet[]
    const scaring = [{ ...first, ability: 'Intimidate' }, ...others] as PokemonSet[]
    const foe = player === 'p1' ? 'p2' : 'p1'
    const sides = { [player]: leaving, [foe]: scaring } as Record<Player, PokemonSet[]>
    const left = new Gen9Game(sides, 'gen9doublescustomgame')
    left.choose('team 1234', 'team 1234')
    left.offer(player, 'switch 3, pass')
    const { log } = left.live.p1
    const { start: begun } = beginLive(buildBattleScript(log, 'p1'), moveRequest(left)).stream
    const { tables, order } = begun
    expect(tables.battleType).toBe('double')
    expect(order).toEqual(player === 'p1' ? [2, 1, 0, 3] : [0, 1, 2, 3])
  })

  // The simulator itself cannot start such a double, so the log here is the battle's own with one
  // lead taken out.
  it('refuses a double where one side leads a single Pokémon', () => {
    for (const lead of ['p1b', 'p2b']) {
      const log = game.live.p1.log
        .split('\n')
        .filter((line) => !line.startsWith(`|switch|${lead}:`))
        .join('\n')
      const run = () => liveStart(buildBattleScript(log, 'p1'), moveRequest(game))
      expect(run).toThrow(LiveStartError)
      expect(run).toThrow('Live play in Emerald needs two Pokémon a side at the start of a double.')
    }
  })
})
