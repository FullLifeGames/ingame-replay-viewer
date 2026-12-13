// The growth rates and experience tables of Black 2 (#199): each base species of @pkmn's Gen 5
// data to its `GROWTH_*` rate, from res/pokemon/<folder>/data.json, and each rate to its
// experience by level, from res/pokemon/growth_rates.csv. The game computes a party Pokémon's level
// from its experience, so a level below 100 needs the table of its species' rate. The folder is
// the species' constant in lower case (generated/species.txt), which the reader holds to the
// constant's name before it takes the file; a forme takes its base species' rate. Part of
// build/gen5/bw2.json under `growth`; the errors name species, rates and files and show no number
// of pokebw2.
import { type Specie, toID } from '@pkmn/data'

import { constantMatches, gen5 } from '../src/gen5/backend/names.ts'
import type { GrowthNumbers } from '../src/gen5/bw2-numbers.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { parsed } from './gen5-bw2-json.ts'
import { listConstants } from './gen5-bw2-trainer.ts'

/** The texts the reader takes: the list of species constants under `speciesList`, the table of
 * experience under `table`, and each base species' data.json under its @pkmn name. */
export type GrowthInput = Readonly<Record<string, string>>

const TABLE = 'res/pokemon/growth_rates.csv'

/** The level whose experience a list must reach, the last one a Pokémon has. */
const LAST_LEVEL = 100

/** Every base species of @pkmn's Gen 5 data, by name. */
export const gen5BaseNames = (): string[] =>
  [...gen5.species].filter((one: Specie) => one.name === one.baseSpecies).map(({ name }) => name)

/** The folder of a species in pokebw2: the name in lower case without its punctuation, a space or
 * a hyphen an underscore, which is the species constant in lower case (checked against the
 * list). */
export const growthFolder = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/[ -]/g, '_')

/** The files the reader takes, by role: the table and each base species' data.json by its name. */
export const GROWTH_FILES: Readonly<Record<string, string>> = {
  table: TABLE,
  ...Object.fromEntries(
    gen5BaseNames().map((name) => [name, `res/pokemon/${growthFolder(name)}/data.json`]),
  ),
}

/** Throws by name on a species whose folder is no constant of the list that names it. */
function checkFolder(name: string, constants: Readonly<Record<string, number>>): void {
  const constant = `SPECIES_${growthFolder(name).toUpperCase()}`
  if (!(constant in constants) || !constantMatches(constant, name)) {
    throw bw2Error(`${name}: the species list has no constant for its folder`)
  }
}

/** The experience lists of the table by rate name, one entry a level from 0. */
function parseTable(text: string): Record<string, number[]> {
  const [head, ...rows] = text.trim().split('\n')
  const names = (head ?? '').trim().split(',')
  if (names[0] !== 'level') throw bw2Error(`${TABLE} does not start with a level column`)
  const lists: Record<string, number[]> = {}
  rows.forEach((row, level) => {
    const cells = row.trim().split(',')
    if (Number(cells[0]) !== level) throw bw2Error(`${TABLE} has a row out of order`)
    names.forEach((rate, column) => {
      if (rate.startsWith('GROWTH_')) (lists[rate] ??= []).push(Number(cells[column]))
    })
  })
  return lists
}

/** Throws by rate name where a list is short, holds no number or falls as the level rises. */
function checkLists(lists: Readonly<Record<string, number[]>>): void {
  for (const [rate, list] of Object.entries(lists)) {
    if (list.length <= LAST_LEVEL) throw bw2Error(`${TABLE} stops before the last level in ${rate}`)
    const rises = list.every(
      (value, level) => Number.isFinite(value) && (level < 1 || value >= (list[level - 1] ?? 0)),
    )
    if (!rises) throw bw2Error(`${rate}'s experience does not rise with the level`)
  }
}

/** A species' rate from its data.json. */
function rateOf(files: GrowthInput, name: string): string {
  const text = files[name]
  if (text === undefined) throw bw2Error(`the growth reader has no data.json of ${name}`)
  const rate = (parsed(text, `${name}'s data.json`) as { growth_rate?: unknown }).growth_rate
  if (typeof rate !== 'string') throw bw2Error(`${name}'s data.json has no growth_rate`)
  return rate
}

/** Each species' rate and each rate's experience by level, once the files agree: every folder is a
 * species constant, every rate has a list, and each list rises to level 100. */
export function growthNumbers(
  files: GrowthInput,
  species: readonly string[] = gen5BaseNames(),
): GrowthNumbers {
  const constants = listConstants(files.speciesList ?? '')
  const lists = parseTable(files.table ?? '')
  checkLists(lists)
  const rates: Record<string, string> = {}
  for (const name of species) {
    checkFolder(name, constants)
    const rate = rateOf(files, name)
    if (lists[rate] === undefined) throw bw2Error(`${name} has ${rate}, which ${TABLE} lacks`)
    rates[toID(name)] = rate
  }
  const used = new Set(Object.values(rates))
  const exp = Object.fromEntries(Object.entries(lists).filter(([rate]) => used.has(rate)))
  return { rates, exp }
}

/** `growthNumbers` of what `readSources` read: the growth files and the list of species. */
export const growthOfSources = (sources: {
  growthFiles: GrowthInput
  speciesList: string
}): GrowthNumbers => growthNumbers({ ...sources.growthFiles, speciesList: sources.speciesList })
