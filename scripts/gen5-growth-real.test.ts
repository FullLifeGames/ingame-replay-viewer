// The growth numbers (#199) on pokebw2's real file: build/gen5/bw2.json, which scripts/gen5-bw2.ts
// generates from the pinned checkout. CI generates the file before the check, so there a missing
// file fails the guard; on a machine without it the relations skip. CI's log is public, so every
// assertion compares names, counts or booleans and shows no number of pokebw2.
import { existsSync, readFileSync } from 'node:fs'

import { type Specie, toID } from '@pkmn/data'
import { describe, expect, it } from 'vitest'

import { gen5, gen5Specie } from '../src/gen5/backend/names.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { weightOf } from '../src/gen5/foe-join.ts'
import { gen5BaseNames, GROWTH_FILES } from './gen5-bw2-growth.ts'
import { listedReader } from './gen5-bw2-source.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

/** More experience than any species needs for level 100: what the backend wrote before the rates. */
const OLD_FULL_EXP = 2_000_000

// Scene: CI must never pass with the spec on the real numbers skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

/** What a species' data.json holds of the members that a foe's join takes from @pkmn (#269). */
interface SpeciesData {
  readonly types: readonly string[]
  readonly base_stats: { readonly attack: number }
  readonly weight: number
}

// Scene: a foe of any species joins a running battle, and the battle's Pokémon takes its types, its
// base Attack and its weight from @pkmn, where the game reads its own data. The files are those of
// the growth rates, so the check stands beside theirs.
describe.skipIf(!existsSync(FILE))('what a join takes from @pkmn on pokebw2’s species', () => {
  const read = listedReader(GEN5_PATHS.pokebw2)
  const apart = (differs: (specie: Specie, data: SpeciesData) => boolean) =>
    gen5BaseNames().filter((name) =>
      differs(gen5Specie(name), JSON.parse(read(GROWTH_FILES[name] ?? '')) as SpeciesData),
    )

  it('is the game’s own for every base species', () => {
    const types = ([first, second = first]: readonly string[]) =>
      [first, second].map((type = '') => `TYPE_${type.toUpperCase()}`).join()
    expect(apart((specie, data) => types(specie.types) !== data.types.join())).toEqual([])
    expect(apart(({ baseStats }, data) => baseStats.atk !== data.base_stats.attack)).toEqual([])
    expect(apart((specie, data) => weightOf(specie) !== data.weight)).toEqual([])
  })
})

describe.skipIf(!existsSync(FILE))('the growth numbers on pokebw2’s real file', () => {
  const { growth } = JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers
  const bases = [...gen5.species].filter(({ name, baseSpecies }) => name === baseSpecies)

  // Scene: a party Pokémon of any species at any level needs its rate.
  it('gives each base species of Gen 5 a rate that has a list', () => {
    const lacking = bases.filter(({ id }) => growth.exp[growth.rates[id] ?? ''] === undefined)
    expect(lacking.map(({ name }) => name)).toEqual([])
    expect(Object.keys(growth.rates).length).toBe(bases.length)
  })

  it('names a species of Gen 5 under each rate', () => {
    const known = new Set(bases.map(({ id }) => id))
    expect(Object.keys(growth.rates).filter((id) => !known.has(toID(id)))).toEqual([])
  })

  it('lists each rate from level 0 to 100, rising with the level', () => {
    const flat = Object.entries(growth.exp).filter(
      ([, list]) =>
        list.length !== 101 || list.some((value, i) => i > 1 && value <= (list[i - 1] ?? 0)),
    )
    expect(flat.map(([rate]) => rate)).toEqual([])
  })

  it('holds level 100 at or below the experience that the backend wrote before', () => {
    const above = Object.entries(growth.exp).filter(([, list]) => (list[100] ?? 0) > OLD_FULL_EXP)
    expect(above.map(([rate]) => rate)).toEqual([])
  })
})
