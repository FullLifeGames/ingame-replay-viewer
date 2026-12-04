// The forms of Black 2 (#140): each forme of @pkmn's Gen 5 data to the form Black 2 numbers it
// by, from pokebw2 at its pin. pokebw2 counts each species' forms (`forms.count` in
// res/pokemon/<species>/data.json) and lists the forms with a personal record of their own
// (res/pokemon/forms.json), but names no forme; @pkmn names them, and the place of a forme in its
// base species' `formeOrder` is its form in the game (D1). The reader holds that order to
// pokebw2's count and records of each species and throws by name where they disagree, and
// gen5-bw2-form-records.ts holds each record to its forme's data; a reorder among formes without
// a record passes (D2). Part of build/gen5/bw2.json under `forms`; the errors name species, formes,
// constants and files, and show no number of pokebw2.
import { type Specie, toID } from '@pkmn/data'

import { gen5 } from '../src/gen5/backend/names.ts'
import type { FormNumbers } from '../src/gen5/bw2-numbers.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { checkFormRecord, type FormeData, formeData, PKMN } from './gen5-bw2-form-records.ts'
import { parsed } from './gen5-bw2-json.ts'

/** One base species with formes in @pkmn's Gen 5 data: each Gen 5 forme other than the base, by
 * name, with its place in the base's `formeOrder`, whether its types, abilities or base stats differ
 * from the base's, and those data. */
export interface SpeciesFormes {
  species: string
  formes: Readonly<Record<string, { place: number; ownData: boolean; data: FormeData }>>
}

/** The texts the reader takes: res/pokemon/forms.json under `records`, each species' data.json under
 * its base species' name, and each forme's record under the forme's name, empty without a file. */
export type FormInput = Readonly<Record<string, string>>

/** The file of the forms with a record of their own. */
const RECORDS = 'res/pokemon/forms.json'

/** True when a forme's types, abilities or base stats differ from its base's. */
const ownData = (forme: Specie, base: Specie) =>
  JSON.stringify([forme.types, forme.abilities, forme.baseStats]) !==
  JSON.stringify([base.types, base.abilities, base.baseStats])

/** The Gen 5 formes of `base` other than itself, at their places in its formeOrder. */
function formesOf(base: Specie): SpeciesFormes['formes'] {
  const order = base.formeOrder ?? []
  return Object.fromEntries(
    order.flatMap((name, place) => {
      const forme = gen5.species.get(name)
      if (forme?.name !== name || place === 0) return []
      return [[name, { place, ownData: ownData(forme, base), data: formeData(forme) }]]
    }),
  )
}

/** Each base species of @pkmn's Gen 5 data with Gen 5 formes, in the data's order. */
export function gen5FormeOrders(): SpeciesFormes[] {
  return [...gen5.species]
    .filter((specie) => specie.name === specie.baseSpecies)
    .map((base) => ({ species: base.name, formes: formesOf(base) }))
    .filter(({ formes }) => Object.keys(formes).length > 0)
}

/** The folder of a species, by its ID (`directory` in pokebw2's tools/data/species_data.py). */
const folderOf = (species: string) => `res/pokemon/${toID(species)}`

/** The file of each forme's record, by the forme's name. pokebw2 has one for some formes alone and
 * says in forms.json for which, so the checkout may lack a file of this list. */
export const FORM_RECORD_FILES: Readonly<Record<string, string>> = Object.fromEntries(
  gen5FormeOrders().flatMap(({ species, formes }) =>
    Object.entries(formes).map(([name, { place }]) => [
      name,
      `${folderOf(species)}/form_${String(place)}.json`,
    ]),
  ),
)

/** The files the reader takes, by role: forms.json, each species' data.json under the name of its
 * base species, and the formes' records. */
export const FORM_FILES: Readonly<Record<string, string>> = {
  records: RECORDS,
  ...Object.fromEntries(
    gen5FormeOrders().map(({ species }) => [species, `${folderOf(species)}/data.json`]),
  ),
  ...FORM_RECORD_FILES,
}

/** pokebw2's constant of a base species, such as SPECIES_LANDORUS. */
const constantOf = (species: string) => `SPECIES_${toID(species).toUpperCase()}`

/** A record's key, as recordKeys gives it. */
const recordKey = (species: string, place: number) => `${constantOf(species)}/${String(place)}`

const isRecord = (entry: unknown): entry is [string, number] =>
  Array.isArray(entry) && typeof entry[0] === 'string' && Number.isInteger(entry[1])

/** The records of forms.json as `SPECIES_X/form` keys. */
function recordKeys(text: string | undefined): Set<string> {
  const records = parsed(text ?? '', RECORDS)
  if (!Array.isArray(records) || !records.every(isRecord)) {
    throw bw2Error(`${RECORDS} is no list of pairs of a species constant and a form`)
  }
  return new Set(records.map(([species, form]) => `${species}/${String(form)}`))
}

/** A species' count of forms and whether its forms change its palette alone. */
function speciesData(files: FormInput, species: string): { count: number; palette: boolean } {
  const text = files[species]
  if (text === undefined) throw bw2Error(`the forms reader has no data.json of ${species}`)
  const data = parsed(text, `${species}'s data.json`) as {
    forms?: { count?: unknown }
    palette_forms?: unknown
  }
  const count = data.forms?.count
  if (typeof count !== 'number') throw bw2Error(`${species}'s data.json has no forms.count`)
  return { count, palette: data.palette_forms === true }
}

/** Throws by name where `order` disagrees with its species' count and the records. */
function checkSpecies(order: SpeciesFormes, files: FormInput, records: Set<string>): void {
  const { species, formes } = order
  const { count, palette } = speciesData(files, species)
  const entries = Object.entries(formes)
  if (entries.length + 1 !== count) {
    throw bw2Error(`${species}: pokebw2 counts other forms than the formes of ${PKMN}`)
  }
  for (const [name, { place, ownData }] of entries) {
    if (place >= count) {
      throw bw2Error(`${name} lies at or past the count of forms pokebw2 gives ${species}`)
    }
    if (ownData && !palette && !records.has(recordKey(species, place))) {
      throw bw2Error(`${name} differs from ${species}, and ${RECORDS} lists no record of its form`)
    }
  }
}

/** Throws by forme name where a record that forms.json lists has no file or other contents than
 * the forme at its place. */
function checkContents({ species, formes }: SpeciesFormes, files: FormInput, records: Set<string>) {
  for (const [name, { place, data }] of Object.entries(formes)) {
    if (!records.has(recordKey(species, place))) continue
    const text = files[name] ?? ''
    if (text === '') {
      throw bw2Error(`${name}: ${RECORDS} lists its record, and the checkout has no file of it`)
    }
    checkFormRecord(name, data, text)
  }
}

/** Throws by constant name on a record of a species or a place that holds no forme in `orders`. */
function checkRecords(records: Set<string>, orders: readonly SpeciesFormes[]): void {
  const places = new Map(
    orders.map(({ species, formes }) => [
      constantOf(species),
      new Set(Object.values(formes).map(({ place }) => place)),
    ]),
  )
  for (const key of records) {
    const [constant = '', form = ''] = key.split('/')
    const held = places.get(constant)
    if (held === undefined) {
      throw bw2Error(
        `${RECORDS} lists a record of ${constant}, a species without formes in ${PKMN}`,
      )
    }
    if (!held.has(Number(form))) {
      throw bw2Error(`${RECORDS} lists a record of ${constant} where ${PKMN} has no forme`)
    }
  }
}

/** Each forme's form, its place in `orders`, once pokebw2's files agree with that order. */
export function formNumbers(
  files: FormInput,
  orders: readonly SpeciesFormes[] = gen5FormeOrders(),
): FormNumbers {
  const records = recordKeys(files.records)
  for (const order of orders) checkSpecies(order, files, records)
  checkRecords(records, orders)
  for (const order of orders) checkContents(order, files, records)
  return Object.fromEntries(
    orders.flatMap(({ formes }) =>
      Object.entries(formes).map(([name, { place }]) => [name, place]),
    ),
  )
}
