// The practice battle's Gen 9 double and VGC teams (#251): what each holds for the runs, and that
// the stand-in's pick and the random player's both get through Team Preview.
import { Dex, toID } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { FORMAT_LABELS } from '../src/web/practice/live-names.ts'
import { pickLead, startFlow } from '../src/web/practice/showdown-flow.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'
import { PRACTICE_TEAMS } from './live-teams.ts'

const DOUBLE = 'gen9doublesou'
const VGC = 'gen9vgc2025regi'

const teamsOf = (format: string): PokemonSet[][] =>
  PRACTICE_TEAMS.filter((team) => team.format === format).map(({ sets }) => [...sets])

const movesOf = (sets: readonly PokemonSet[]) =>
  sets.flatMap((set) => set.moves.map((move) => Dex.moves.get(move)))

/** Spread moves, the ones that hit the ally too among them. */
const spreads = (sets: readonly PokemonSet[]) =>
  movesOf(sets).filter(({ target }) => target.startsWith('allAdjacent'))

/** What the stand-in sends for the second member as the lead, without its request's ID. */
function leadChoice(game: Gen9Game, format: string): string {
  const lead = game.live.p1.request
  if (lead?.requestType !== 'team') throw new Error('no Team Preview')
  const flow = { ...startFlow(`/battle-${format}-1`, 'Practice 1234'), lead }
  const sent = pickLead(flow, 1).commands.map(({ text }) => text)
  return sent.join().replace(/^\/choose (.*)\|\d+$/, '$1')
}

/** The random player's answer to its Team Preview, without the request's ID. */
function foeChoice(game: Gen9Game): string {
  const { request } = game.live.p2
  if (request === undefined) throw new Error('no Team Preview')
  return (pickChoice(request, seededRandom(1)) ?? '').replace(/\|\d+$/, '')
}

const ownSpecies = (game: Gen9Game) =>
  game.live.p1.request?.side?.pokemon.map(({ speciesForme }) => speciesForme) ?? []

describe('the Gen 9 double and VGC sample teams', () => {
  it('stand after the older teams, with their words', () => {
    expect(PRACTICE_TEAMS.slice(6, 10).map(({ format }) => format)).toEqual([
      DOUBLE,
      DOUBLE,
      VGC,
      VGC,
    ])
    expect([FORMAT_LABELS[DOUBLE], FORMAT_LABELS[VGC]]).toEqual([
      'Gen 9 Doubles OU',
      'Gen 9 VGC 2025 Reg I',
    ])
  })

  // Scene: the module's run compares the parties, and these change a benched Pokémon or a team
  // without a log line, or hide a species.
  it('hold six species each, a Tera type, and nothing that a run cannot compare', () => {
    for (const sets of [...teamsOf(DOUBLE), ...teamsOf(VGC)]) {
      expect(new Set(sets.map(({ species }) => Dex.species.get(species).num)).size).toBe(6)
      expect(sets.filter(({ teraType }) => !Dex.types.get(teraType ?? '').exists)).toEqual([])
      const abilities = sets.map(({ ability }) => toID(ability))
      for (const out of ['illusion', 'regenerator', 'naturalcure', 'imposter'])
        expect(abilities).not.toContain(out)
    }
  })

  // Scene: the player's Doubles OU team, which the runs press each kind of pick with.
  it('give the near double an ally move, a redirection, a flinch, a swap and a pivot', () => {
    const moves = movesOf(teamsOf(DOUBLE)[0] ?? []).map(({ id }) => id)
    for (const id of ['helpinghand', 'fakeout', 'earthquake', 'allyswitch'])
      expect(moves).toContain(id)
    expect(moves.some((id) => id === 'followme' || id === 'ragepowder')).toBe(true)
    expect(moves.some((id) => id === 'uturn' || id === 'partingshot')).toBe(true)
  })

  it('give each VGC team a spread move', () => {
    for (const sets of teamsOf(VGC)) expect(spreads(sets).length).toBeGreaterThan(0)
  })

  // Scene: the stand-in offers one lead and sends `team 2`; the server fills in the rest.
  it.each([
    [DOUBLE, 6],
    [VGC, 4],
  ])('get through Team Preview of %s with the stand-in’s lead', (format, brought) => {
    const [near = [], far = []] = teamsOf(format)
    const game = new Gen9Game({ p1: near, p2: far }, format)
    const choice = leadChoice(game, format)
    expect(choice).toBe('team 2')
    const foe = foeChoice(game)
    expect(foe).toMatch(/^team [1-6]$/)
    game.choose(choice, foe)
    expect(game.live.p1.request?.requestType).toBe('move')
    const own = ownSpecies(game)
    expect(own).toHaveLength(brought)
    expect(own.slice(0, 2)).toEqual([near[1]?.species, near[0]?.species])
  })
})
