// A forme of the battle that ends with the faint of its Pokémon, in live play (#271): Showdown takes
// it back there, and the request names the species that the party list has to show from then on.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { readState } from './jump/state'
import { beginLive, type LiveStream, nextPart } from './live'
import { lateLive } from './live-late'
import { LiveScripts } from './live-script'
import { Gen9Game, setOf } from './live-sim-testing'
import type { Instruction } from './stream/instructions'
import { checkOrder } from './stream/order'
import { speciesOf } from './tables/lookup'

const numberOf = (species: string) => speciesOf(species).number

const weak = (name: string, ability: string, moves: string[], more: Partial<PokemonSet> = {}) => ({
  ...setOf(name, moves),
  ability,
  level: 1,
  ...more,
})
const TWO_FOES = () => [setOf('Mewtwo', ['Splash', 'Psychic']), setOf('Gengar', ['Splash'])]
const PSYCHIC = 'move 2'

/** The battle after `turns`, as a page follows it that played along, with the parts it wrote. */
function played(
  p1: PokemonSet[],
  turns: readonly (readonly [string, string?])[],
  format = 'gen9customgame',
) {
  const game = new Gen9Game({ p1, p2: TWO_FOES() }, format)
  game.choose(`team ${p1.map((_, at) => at + 1).join('')}`, 'team 12')
  const scripts = new LiveScripts()
  const script = () => scripts.at(game.live.p1)
  const first = script()
  if (first === undefined) throw new Error('no script yet')
  const begun = beginLive(first, game.live.p1.request as Protocol.MoveRequest).stream
  let stream = begun
  for (const [near, far] of turns) {
    game.choose(near, far)
    const now = script()
    if (now !== undefined) stream = nextPart(stream, now, game.live.p1.request)?.stream ?? stream
  }
  checkOrder({ ...stream.start.tables, instructions: stream.whole })
  return { game, stream, begun, script }
}

/** The near party's species by slot, as the game holds them after `stream`. */
const speciesIn = ({ start, whole }: Pick<LiveStream, 'start' | 'whole'>) =>
  readState({ ...start.tables, instructions: whole }, whole.length).parties.near.flatMap((slot) =>
    slot === null ? [] : [slot.species],
  )

const NEXT: ReadonlySet<string> = new Set(['choose', 'switchIn'])

/** Each FORM_CHANGE that draws nothing, with the op before it, and which comes first after it: the
 * menu or an entry. */
const silent = (ops: readonly Instruction[]) =>
  ops.flatMap((one, at) =>
    one.op === 'formChange' && one.look === 'none'
      ? [
          [
            ops[at - 1]?.op,
            one.species,
            one.lasting,
            ops.slice(at).find(({ op }) => NEXT.has(op))?.op,
          ],
        ]
      : [],
  )

const AEGISLASH = () => weak('Aegislash', 'Stance Change', ['Shadow Sneak'])
const MORPEKO = () => weak('Morpeko', 'Hunger Switch', ['Splash'], { teraType: 'Water' })
const BENCH = () => setOf('Rabsca', ['Revival Blessing', 'Splash'])

describe('a forme of the battle at the faint in live play (#271)', { timeout: 30_000 }, () => {
  it('ends before the list that asks for the next Pokémon', () => {
    const { stream } = played([AEGISLASH(), BENCH()], [['move 1', PSYCHIC]])
    expect(silent(stream.whole)).toEqual([['print', numberOf('Aegislash'), false, 'choose']])
    expect(speciesIn(stream)[0]).toBe(numberOf('Aegislash'))
  })

  it('goes once, and leaves the later parts alone', () => {
    const turns = [['move 1', PSYCHIC], ['switch 2'], ['move 2', 'move 1']] as const
    const { stream } = played([AEGISLASH(), BENCH()], turns)
    expect(silent(stream.whole)).toHaveLength(1)
  })

  it('ends a Mega Evolution', () => {
    const mega = weak('Charizard', 'Blaze', ['Splash'], { item: 'Charizardite X' })
    const { stream } = played([mega, BENCH()], [['move 1 mega', PSYCHIC]])
    expect(stream.whole.some(({ op }) => op === 'megaEvolve')).toBe(true)
    expect(silent(stream.whole)).toEqual([['print', numberOf('Charizard'), false, 'choose']])
  })

  it('ends the forme that a Terastallized Morpeko kept, for good', () => {
    const turns = [
      ['move 1', 'move 1'],
      ['move 1 terastallize', PSYCHIC],
    ] as const
    const { stream } = played([MORPEKO(), BENCH()], turns)
    expect(silent(stream.whole).at(-1)).toEqual(['print', numberOf('Morpeko'), true, 'choose'])
  })

  it('leaves alone a form that Showdown keeps for good', () => {
    const palafin = weak('Palafin', 'Zero to Hero', ['Splash'])
    const turns = [
      ['switch 2', 'move 1'],
      ['switch 2', PSYCHIC],
    ] as const
    const { stream } = played([palafin, BENCH()], turns)
    expect(stream.whole.at(-1)).toMatchObject({ op: 'choose', menu: 'switch' })
    expect(speciesIn(stream)[0]).toBe(numberOf('Palafin-Hero'))
  })

  it('writes nothing for a cosmetic forme and for a Pokémon in its own species', () => {
    const gastrodon = weak('Gastrodon-East', 'Sticky Hold', ['Splash'])
    const { stream } = played([gastrodon, BENCH()], [['move 1', PSYCHIC]])
    expect(silent(stream.whole)).toEqual([])
  })

  it('brings a Pokémon back from Revival Blessing in its own species', () => {
    const turns = [
      ['move 1', 'move 1'],
      ['move 1 terastallize', PSYCHIC],
      ['switch 2'],
      ['move 1', 'move 1'],
      ['switch 2'],
      ['switch 2', 'move 1'],
    ] as const
    const { stream, game } = played([MORPEKO(), BENCH()], turns)
    expect(game.live.p1.log).toContain('|switch|p1a: Morpeko|Morpeko, L1')
    // At the turn's end Morpeko takes its Hangry forme again.
    const entry = stream.whole.findLastIndex(({ op }) => op === 'switchIn') + 1
    const held = { ...stream.start.tables, instructions: stream.whole }
    const { parties, places } = readState(held, entry)
    expect(places.near).toMatchObject({ slot: 0, species: numberOf('Morpeko') })
    expect(parties.near[0]?.gimmick).toBeUndefined()
  })

  // The catch-up brings a lasting forme back on a visit of its Pokémon, and the faint has ended it.
  it('is over for a page that comes after the faint', () => {
    const turns = [
      ['move 1', 'move 1'],
      ['move 1 terastallize', PSYCHIC],
      ['switch 2'],
      ['move 2', 'move 1'],
    ] as const
    const { stream, begun, script, game } = played([MORPEKO(), BENCH()], turns)
    const now = script()
    const late = now && lateLive(begun, now, game.live.p1.request)
    if (late === undefined) throw new Error('no late part')
    checkOrder({ ...late.stream.start.tables, instructions: late.stream.whole })
    expect(late.opening).toBeGreaterThan(0)
    expect(speciesIn(late.stream)).toEqual(speciesIn(stream))
    expect(speciesIn(late.stream)[0]).toBe(numberOf('Morpeko'))
  })
})

describe('a forme at the faint in a double (#271)', { timeout: 30_000 }, () => {
  const double = (p1: PokemonSet[], turns: readonly (readonly [string, string?])[]) =>
    played(p1, turns, 'gen9doublescustomgame')

  it('ends at the place it left, also where nobody comes in for it', () => {
    const turns = [['move 1 1, move 2', 'move 2 1, move 1']] as const
    const { stream } = double([AEGISLASH(), BENCH()], turns)
    expect(silent(stream.whole).map(([, species]) => species)).toEqual([numberOf('Aegislash')])
    expect(speciesIn(stream)[0]).toBe(numberOf('Aegislash'))
  })
})
