import { Teams, TeamValidator, toID } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { ILLUSION } from '../src/gen5/backend/ruled-set.ts'
import { LIVE_TEAMS } from '../src/gen5/backend/live-testing.ts'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import { foeTeam, packedTeams, PRACTICE_TEAMS } from './live-teams.ts'

/** What a packed set must keep, as IDs: the pack writes IDs, and the unpack keeps them. */
const idsOf = (set: PokemonSet) => ({
  species: toID(set.species),
  item: toID(set.item),
  ability: toID(set.ability),
  moves: set.moves.map(toID),
  nature: toID(set.nature),
  evs: set.evs,
})

describe('the practice battle’s sample teams', () => {
  it('each sample team passes its own format at level 100, and the game can play it', () => {
    expect(PRACTICE_FORMAT).toBe('gen5ou')
    expect(PRACTICE_TEAMS.map(({ format }) => format)).toEqual([
      'gen5ou',
      'gen5ou',
      'gen9ou',
      'gen9ou',
    ])
    for (const { name, format, sets } of PRACTICE_TEAMS) {
      expect(new TeamValidator(format).validateTeam([...sets]), name).toBeNull()
      expect(sets.map((set) => set.level)).toEqual(Array<number>(6).fill(100))
      expect(sets.filter((set) => set.ability === ILLUSION)).toEqual([])
    }
  })

  it('keeps the Gen 5 teams as they were', () => {
    const species = (sets: readonly PokemonSet[]) => sets.map((set) => set.species)
    expect(PRACTICE_TEAMS.slice(0, 2).map(({ sets }) => species(sets))).toEqual([
      species(LIVE_TEAMS.p1),
      species(LIVE_TEAMS.p2),
    ])
    expect(PRACTICE_TEAMS[0]?.name).toBe(
      `${LIVE_TEAMS.p1[0]?.species ?? ''}, ${LIVE_TEAMS.p1[1]?.species ?? ''} and 4 more`,
    )
  })

  it('gives each format its own foe team: another than the player took', () => {
    const teams = packedTeams()
    const foe = (format: string, taken?: number) => foeTeam(teams, format, taken)?.team
    expect(foe('gen5ou')).toBe(teams[1]?.team)
    expect(foe('gen5ou', 0)).toBe(teams[1]?.team)
    expect(foe('gen5ou', 1)).toBe(teams[0]?.team)
    expect(foe('gen9ou')).toBe(teams[3]?.team)
    expect(foe('gen9ou', 2)).toBe(teams[3]?.team)
    expect(foe('gen9ou', 3)).toBe(teams[2]?.team)
    expect(foe('gen9ou', 0)).toBe(teams[3]?.team)
    expect(foe('gen7ou', 0)).toBeUndefined()
  })

  it('names each team by its first two members', () => {
    const named = ([first, second]: readonly PokemonSet[]) =>
      `${String(first?.species)}, ${String(second?.species)} and 4 more`
    expect(PRACTICE_TEAMS.map(({ name }) => name)).toEqual(
      PRACTICE_TEAMS.map(({ sets }) => named(sets)),
    )
  })

  it('packs each team as Showdown takes it from /utm', () => {
    const packed = packedTeams()
    expect(packed.map(({ name }) => name)).toEqual(PRACTICE_TEAMS.map(({ name }) => name))
    for (const [at, { team }] of packed.entries()) {
      const sets = PRACTICE_TEAMS[at]?.sets ?? []
      const unpacked = Teams.unpack(team) ?? []
      expect(unpacked.map(idsOf)).toEqual(sets.map(idsOf))
    }
  })
})
