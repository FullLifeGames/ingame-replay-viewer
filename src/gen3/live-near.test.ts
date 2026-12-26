// The near side of a live battle with no Team Preview (#258): the log names a member once it comes
// in, and the first request lists all of them. Each party slot is the member's row in that request.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { trueLog } from '../live/true-log'
import { truthOf } from '../live/truth'
import { buildBattleScript } from '../script/build'
import { beginLive, nextPart } from './live'
import { liveStart } from './live-start'
import { Gen9Game, setOf } from './live-sim-testing'
import { speciesOf } from './tables/lookup'

const MOVES = ['Splash', 'U-turn']
const FORMAT = 'gen9randombattle'

/** Scizor, the third, has a nickname, is shiny, female and level 50. */
const mine = (): PokemonSet[] => [
  setOf('Blissey', MOVES, 84),
  setOf('Gengar', MOVES, 81),
  { ...setOf('Scizor', MOVES, 50), name: 'Shears', shiny: true, gender: 'F' },
  setOf('Snorlax', MOVES),
  setOf('Lucario', MOVES),
  setOf('Garchomp', MOVES, 76),
]
const foes = () => [setOf('Mewtwo', MOVES), setOf('Ditto', MOVES)]

const requestOf = ({ live }: Gen9Game): Protocol.MoveRequest => {
  const { request } = live.p1
  if (request?.requestType !== 'move') throw new Error('no move request is open')
  return request
}
const scriptOf = ({ live }: Gen9Game) => buildBattleScript(live.p1.log, 'p1')

// Scene: Blissey leads; the log has shown no other member of the near side.
describe('the start without Team Preview', () => {
  const game = new Gen9Game({ p1: mine(), p2: foes() }, FORMAT)
  const request = requestOf(game)
  const { tables, order, brought } = liveStart(scriptOf(game), request)

  it('fills the six near slots in the request’s rows', () => {
    const { near } = tables.parties
    const names = ['Blissey', 'Gengar', 'Scizor', 'Snorlax', 'Lucario', 'Garchomp']
    expect(near.map((mon) => mon?.species)).toEqual(names.map((name) => speciesOf(name).number))
    expect(near.map((mon) => mon?.level)).toEqual([84, 81, 50, 100, 100, 76])
    expect(near.map((mon) => mon?.maxHp)).toEqual(request.side.pokemon.map(({ maxhp }) => maxhp))
    expect(near[2]).toMatchObject({ gender: 'female', shiny: true, nickname: 'Shears' })
    expect([order, brought]).toEqual([
      [0, 1, 2, 3, 4, 5],
      [0, 1, 2, 3, 4, 5],
    ])
  })

  it('counts six Pokémon a side, and holds of the foe’s the one that is in', () => {
    const { far } = tables.parties
    expect(tables.trainers.near).toMatchObject({ teamSize: 6, revealed: 6 })
    expect(tables.trainers.far).toMatchObject({ revealed: 1 })
    expect(far.map((mon) => mon?.species)).toEqual([
      speciesOf('Mewtwo').number,
      ...Array.from({ length: 5 }, () => undefined),
    ])
  })

  it('stops by name on a Pokémon of the log that the request lacks', () => {
    const [, ...others] = request.side.pokemon
    const without = { ...request, side: { ...request.side, pokemon: others } }
    expect(() => liveStart(scriptOf(game), without)).toThrow('the request lists no Blissey')
  })
})

// Scene: Snorlax comes in for Blissey, then Scizor for Snorlax: the log's second and third member.
it('keeps each member’s slot as the log comes to show it', () => {
  const game = new Gen9Game({ p1: mine(), p2: foes() }, FORMAT)
  let { stream } = beginLive(scriptOf(game), requestOf(game))
  const entries = []
  const orders = []
  for (const choice of ['switch 4', 'switch 3', 'move 1']) {
    game.choose(choice, 'move 1')
    const part = nextPart(stream, scriptOf(game), requestOf(game))
    if (part === undefined) throw new Error('the request opened no menu')
    entries.push(part.stream.held.findLast(({ op }) => op === 'switchIn'))
    orders.push(part.stream.whole.at(-1))
    stream = part.stream
  }
  expect(entries).toMatchObject([
    { side: 'near', slot: 3 },
    { side: 'near', slot: 2 },
    { side: 'near', slot: 2 },
  ])
  expect(orders).toMatchObject([
    { op: 'choose', order: [3, 1, 2, 0, 4, 5] },
    { op: 'choose', order: [2, 1, 3, 0, 4, 5] },
    { op: 'choose', order: [2, 1, 3, 0, 4, 5] },
  ])
})

// Scene: Terapagos leads, and Tera Shift changes it before turn 1. The log shows the change, so the
// game starts on the form and the maximum HP it came in with.
it('starts a lead that changed before turn 1 as it came in', () => {
  const lead = { ...setOf('Terapagos', MOVES), ability: 'Tera Shift' }
  const game = new Gen9Game({ p1: [lead, ...mine().slice(1)], p2: foes() }, FORMAT)
  const { stream } = beginLive(scriptOf(game), requestOf(game))
  const [near] = stream.start.tables.parties.near
  const [, , max] = /\|switch\|p1a: Terapagos\|[^|]*\|(\d+)\/(\d+)/.exec(game.live.p1.log) ?? []

  expect(near).toMatchObject({ species: speciesOf('Terapagos').number, maxHp: Number(max) })
  const now = requestOf(game).side.pokemon[0]?.maxhp ?? 0
  expect(now).toBeGreaterThan(Number(max))
  expect(stream.held.slice(0, 4).map(({ op }) => op)).not.toContain('maxHp')
  expect(stream.held).toContainEqual(expect.objectContaining({ op: 'maxHp', maxHp: now }))
})

// Scene: two Blissey of one name; the log by the true names tells them apart.
it('names a member as Showdown does, not by the true log’s own name for it', () => {
  const team = [...mine().slice(0, 5), setOf('Blissey', MOVES, 70)]
  const game = new Gen9Game({ p1: team, p2: foes() }, 'gen9customgame@@@!Team Preview')
  const { log } = trueLog(truthOf(game.live.p1), game.live.p1.log)
  const { stream } = beginLive(buildBattleScript(log, 'p1'), requestOf(game))
  const { near } = stream.start.tables.parties

  expect(near.map((mon) => mon?.nickname).filter((name) => name === 'Blissey')).toHaveLength(2)
  expect(near[5]?.level).toBe(70)
})
