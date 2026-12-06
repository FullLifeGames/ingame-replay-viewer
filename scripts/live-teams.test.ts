import { Teams, TeamValidator, toID } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { ILLUSION } from '../src/gen5/backend/ruled-set.ts'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import { packedTeams, PRACTICE_TEAMS } from './live-teams.ts'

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
  it('each sample team passes Gen 5 OU at level 100, and Black 2 can play it', () => {
    expect(PRACTICE_FORMAT).toBe('gen5ou')
    const validator = new TeamValidator(PRACTICE_FORMAT)
    expect(PRACTICE_TEAMS).toHaveLength(2)
    for (const { name, sets } of PRACTICE_TEAMS) {
      expect(validator.validateTeam([...sets]), name).toBeNull()
      expect(sets.map((set) => set.level)).toEqual(Array<number>(6).fill(100))
      expect(sets.filter((set) => set.ability === ILLUSION)).toEqual([])
    }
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
