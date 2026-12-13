// The growth numbers (#199) on pokebw2's real file: build/gen5/bw2.json, which scripts/gen5-bw2.ts
// generates from the pinned checkout. CI generates the file before the check, so there a missing
// file fails the guard; on a machine without it the relations skip. CI's log is public, so every
// assertion compares names, counts or booleans and shows no number of pokebw2.
import { existsSync, readFileSync } from 'node:fs'

import { toID } from '@pkmn/data'
import { describe, expect, it } from 'vitest'

import { gen5 } from '../src/gen5/backend/names.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

/** More experience than any species needs for level 100: what the backend wrote before the rates. */
const OLD_FULL_EXP = 2_000_000

// Scene: CI must never pass with the spec on the real numbers skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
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
