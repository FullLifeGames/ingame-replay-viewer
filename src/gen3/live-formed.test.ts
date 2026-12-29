// A forme of the battle that ends as its Pokémon leaves the field, in live play (#259): Showdown
// writes no line for that end, and the game's party list opens at any menu. So the stream turns the
// party's Pokémon back where it leaves. A replay never opens the list and keeps its bytes.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { beginLive, type LiveStream, nextPart } from './live'
import { Gen9Game, setOf } from './live-sim-testing'
import { decodeStream } from './stream/decode'
import type { Instruction } from './stream/instructions'
import { speciesOf } from './tables/lookup'
import { translate } from './translate'

const numberOf = (species: string) => speciesOf(species).number

const blade = (...moves: string[]): PokemonSet => ({
  ...setOf('Aegislash', moves),
  ability: 'Stance Change',
})
const morpeko = (): PokemonSet => ({
  ...setOf('Morpeko', ['Splash']),
  ability: 'Hunger Switch',
  teraType: 'Water',
})
const bench = () => setOf('Snorlax', ['Splash'])
const foe = (...moves: string[]) => [setOf('Mew', moves), setOf('Gengar', ['Splash'])]

const scriptOf = (game: Gen9Game) => buildBattleScript(game.live.p1.log, 'p1')

/** The stream after each of `turns`, the player's choice and the foe's. */
function played(
  teams: Record<'p1' | 'p2', PokemonSet[]>,
  turns: readonly (readonly [string, string?])[],
): { stream: LiveStream; game: Gen9Game } {
  const game = new Gen9Game(teams)
  game.choose('team 12', 'team 12')
  let { stream } = beginLive(scriptOf(game), game.live.p1.request as Protocol.MoveRequest)
  for (const [p1, p2] of turns) {
    game.choose(p1, p2)
    stream = nextPart(stream, scriptOf(game), game.live.p1.request)?.stream ?? stream
  }
  return { stream, game }
}

const opsOf = (stream: LiveStream) => decodeStream(stream.bytes).instructions

const isBack = (one: Instruction) => one.op === 'formChange' && one.look === 'none' && !one.lasting

/** Each change back that draws nothing and does not last: its place, its species and the ops
 * around it. */
const backs = (ops: readonly Instruction[]) =>
  ops.flatMap((one, at) =>
    one.op === 'formChange' && isBack(one)
      ? [{ side: one.side, species: one.species, before: ops[at + 1]?.op }]
      : [],
  )

const SHIELD = numberOf('Aegislash')
const backNear: unknown = expect.objectContaining({
  side: 'near',
  species: SHIELD,
  before: 'withdraw',
})

describe(
  'a forme of the battle that leaves the field in live play (#259)',
  { timeout: 30_000 },
  () => {
    it('turns back right before the recall of a switch', () => {
      const teams = { p1: [blade('Shadow Sneak'), bench()], p2: foe('Splash') }
      const { stream } = played(teams, [
        ['move 1', 'move 1'],
        ['switch 2', 'move 1'],
      ])
      expect(backs(opsOf(stream))).toEqual([backNear])
    })

    it('turns back where a pivot move takes it out', () => {
      const teams = { p1: [blade('U-turn'), bench()], p2: foe('Splash') }
      const { stream } = played(teams, [['move 1', 'move 1'], ['switch 2']])
      expect(backs(opsOf(stream))).toEqual([backNear])
    })

    it('turns back where the foe drags it out', () => {
      const teams = { p1: [blade('Shadow Sneak'), bench()], p2: foe('Roar') }
      const { stream } = played(teams, [['move 1', 'move 1']])
      expect(backs(opsOf(stream))).toEqual([backNear])
    })

    // The faint's cry is that of the party's species, so a change before it would be heard. The page
    // writes it behind the faint, from the request (live-fainted-forme.test.ts, #271).
    it('faints in its forme and turns back behind the faint', () => {
      const p1 = [{ ...blade('Shadow Sneak'), level: 1 }, bench()]
      const { stream } = played({ p1, p2: foe('Flamethrower') }, [['move 1', 'move 1']])
      const ops = opsOf(stream)
      expect(backs(ops)).toEqual([{ side: 'near', species: SHIELD, before: 'choose' }])
      expect(ops.findIndex(({ op }) => op === 'faint')).toBeLessThan(ops.findLastIndex(isBack))
    })

    it('leaves alone a Pokémon that stands in its own species as it leaves', () => {
      const teams = { p1: [blade('Shadow Sneak', "King's Shield"), bench()], p2: foe('Splash') }
      const { stream } = played(teams, [
        ['move 1', 'move 1'],
        ['move 2', 'move 1'],
        ['switch 2', 'move 1'],
      ])
      expect(backs(opsOf(stream))).toEqual([])
    })

    it('turns back the Pokémon alone, where a foe copied its forme', () => {
      const ditto = { ...setOf('Ditto', ['Transform']), ability: 'Imposter' }
      const teams = {
        p1: [blade('Shadow Sneak'), bench()],
        p2: [setOf('Mew', ['Splash']), ditto],
      }
      const { stream, game } = played(teams, [
        ['move 1', 'move 1'],
        ['move 1', 'switch 2'],
        ['switch 2', 'move 1'],
      ])
      expect(game.live.p1.log).toContain('|-transform|p2a: Ditto|p1a: Aegislash')
      expect(backs(opsOf(stream))).toEqual([backNear])
    })

    it('turns a Hangry Morpeko back, unless it Terastallized', () => {
      const teams = { p1: [morpeko(), bench()], p2: foe('Splash') }
      const hungry = played(teams, [
        ['move 1', 'move 1'],
        ['switch 2', 'move 1'],
      ])
      expect(backs(opsOf(hungry.stream))).toEqual([
        expect.objectContaining({ species: numberOf('Morpeko'), before: 'withdraw' }),
      ])
      const tera = played(teams, [
        ['move 1', 'move 1'],
        ['move 1 terastallize', 'move 1'],
        ['switch 2', 'move 1'],
      ])
      expect(backs(opsOf(tera.stream))).toEqual([])
    })

    it('keeps a replay of the same battle free of it', () => {
      const teams = { p1: [blade('Shadow Sneak'), bench()], p2: foe('Splash') }
      const { game } = played(teams, [
        ['move 1', 'move 1'],
        ['switch 2', 'move 1'],
      ])
      const { instructions } = translate(scriptOf(game))
      expect(instructions.map(({ instruction }) => instruction).filter(isBack)).toEqual([])
    })
  },
)
