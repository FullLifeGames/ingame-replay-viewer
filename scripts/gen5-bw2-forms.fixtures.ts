// The invented form data that the forms reader's spec hands to it (#140): res/pokemon/forms.json
// and four species' data.json under pokebw2's keys, with counts and records of their own, and an
// invented order of @pkmn's formes that puts each forme at a place of its own, among spare formes
// that no game has. scripts/gen5-fixtures-real.test.ts compares what the reader computes from them
// with the generated numbers.
import type { FormInput, SpeciesFormes } from './gen5-bw2-forms.ts'

const forme = (place: number, ownData: boolean) => ({ place, ownData })

/** The invented order: Landorus with two spare formes before its Therian one, Rotom with five
 * spares before three formes of its own data, at places past any Rotom form the game has, Keldeo with a spare before its Resolute one, and Arceus as a palette
 * species whose formes differ in their types and have no record. */
export const FORM_ORDER: readonly SpeciesFormes[] = [
  {
    species: 'Landorus',
    formes: {
      'Landorus-Spring': forme(1, false),
      'Landorus-Summer': forme(2, false),
      'Landorus-Therian': forme(3, true),
    },
  },
  {
    species: 'Rotom',
    formes: {
      'Rotom-Bell': forme(1, false),
      'Rotom-Kite': forme(2, false),
      'Rotom-Drum': forme(3, false),
      'Rotom-Horn': forme(4, false),
      'Rotom-Clock': forme(5, false),
      'Rotom-Lamp': forme(6, true),
      'Rotom-Heat': forme(7, true),
      'Rotom-Wash': forme(8, true),
    },
  },
  {
    species: 'Keldeo',
    formes: { 'Keldeo-Calm': forme(1, false), 'Keldeo-Resolute': forme(2, false) },
  },
  { species: 'Arceus', formes: { 'Arceus-Fire': forme(1, true), 'Arceus-Water': forme(2, true) } },
]

/** A species' data.json with the keys the reader takes and one it leaves, at a sprite place past
 * any sprite table of the game. */
export const dataJson = (count: number, paletteForms = false): string =>
  JSON.stringify({ forms: { count, sprite_offset: 50000 }, palette_forms: paletteForms }, null, 4)

/** A forms.json of `records`, in pokebw2's form of one pair a line. */
export const formsJson = (records: readonly (readonly [string, number])[]): string =>
  `[\n${records.map(([species, form]) => `    [ "${species}", ${String(form)} ]`).join(',\n')}\n]\n`

/** The records: each forme whose data differs, Keldeo-Resolute's, and none of Arceus's. */
export const FORM_RECORDS: readonly (readonly [string, number])[] = [
  ['SPECIES_ROTOM', 6],
  ['SPECIES_ROTOM', 7],
  ['SPECIES_ROTOM', 8],
  ['SPECIES_KELDEO', 2],
  ['SPECIES_LANDORUS', 3],
]

export const FORM_INPUT: FormInput = {
  records: formsJson(FORM_RECORDS),
  Landorus: dataJson(4),
  Rotom: dataJson(9),
  Keldeo: dataJson(3),
  Arceus: dataJson(3, true),
}
