// The invented form data that the forms reader's spec hands to it (#140): res/pokemon/forms.json
// and four species' data.json under pokebw2's keys, with counts and records of their own, and an
// invented order of @pkmn's formes that puts each forme at a place of its own, among spare formes
// that no game has. scripts/gen5-fixtures-real.test.ts compares what the reader computes from them
// with the generated numbers.
import type { FormeData } from './gen5-bw2-form-records.ts'
import type { FormInput, SpeciesFormes } from './gen5-bw2-forms.ts'

/** A forme's stats from `first` up, each past a byte, so no Pokémon of the game has one. */
const formeData = (
  types: readonly string[],
  first: number,
  abilities?: readonly string[],
): FormeData => ({
  types,
  abilities,
  stats: {
    hp: first,
    atk: first + 1,
    def: first + 2,
    spa: first + 3,
    spd: first + 4,
    spe: first + 5,
  },
})

/** What the formes without a record hold in the invented order; no record is compared with it. */
const PLAIN = formeData(['Dark'], 900, ['Pickup'])

const forme = (place: number, ownData: boolean, data: FormeData = PLAIN) => ({
  place,
  ownData,
  data,
})

/** The invented order: Landorus with two spare formes before its Therian one, Rotom with five
 * spares before three formes of its own data, at places past any Rotom form the game has, Keldeo with a spare before its Resolute one, and Arceus as a palette
 * species whose formes differ in their types and have no record. Keldeo-Resolute holds no abilities,
 * as a forme that a battle alone brings. */
export const FORM_ORDER: readonly SpeciesFormes[] = [
  {
    species: 'Landorus',
    formes: {
      'Landorus-Spring': forme(1, false),
      'Landorus-Summer': forme(2, false),
      'Landorus-Therian': forme(3, true, formeData(['Rock', 'Ice'], 700, ['Static'])),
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
      'Rotom-Lamp': forme(6, true, formeData(['Bug'], 400, ['Levitate'])),
      'Rotom-Heat': forme(
        7,
        true,
        formeData(['Bug', 'Fire'], 500, ['Levitate', 'Run Away', 'Rain Dish']),
      ),
      'Rotom-Wash': forme(8, true, formeData(['Bug', 'Water'], 500, ['Levitate'])),
    },
  },
  {
    species: 'Keldeo',
    formes: {
      'Keldeo-Calm': forme(1, false),
      'Keldeo-Resolute': forme(2, false, formeData(['Water'], 600)),
    },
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

/** A forme's record with the keys the reader takes and one it leaves: the constants of its types
 * and abilities, the last of them the hidden one, and its stats from `first` up in pokebw2's keys. */
export const recordJson = (
  types: readonly [string, string],
  [one, two, hidden]: readonly [string, string, string],
  first: number,
): string =>
  JSON.stringify({
    base_stats: {
      special_defense: first + 4,
      special_attack: first + 3,
      speed: first + 5,
      defense: first + 2,
      attack: first + 1,
      hp: first,
    },
    types: types.map((type) => `TYPE_${type}`),
    catch_rate: 999,
    abilities: [`ABILITY_${one}`, `ABILITY_${two}`],
    hidden_ability: `ABILITY_${hidden}`,
  })

/** The records' texts: a forme of one type names it twice, and a forme without a hidden ability
 * names none or its first one again. */
const RECORD_TEXTS: FormInput = {
  'Landorus-Therian': recordJson(['ROCK', 'ICE'], ['STATIC', 'NONE', 'STATIC'], 700),
  'Rotom-Lamp': recordJson(['BUG', 'BUG'], ['LEVITATE', 'NONE', 'NONE'], 400),
  'Rotom-Heat': recordJson(['BUG', 'FIRE'], ['LEVITATE', 'RUN_AWAY', 'RAIN_DISH'], 500),
  'Rotom-Wash': recordJson(['BUG', 'WATER'], ['LEVITATE', 'NONE', 'NONE'], 500),
  'Keldeo-Resolute': recordJson(['WATER', 'WATER'], ['PICKUP', 'NONE', 'NONE'], 600),
}

export const FORM_INPUT: FormInput = {
  ...RECORD_TEXTS,
  records: formsJson(FORM_RECORDS),
  Landorus: dataJson(4),
  Rotom: dataJson(9),
  Keldeo: dataJson(3),
  Arceus: dataJson(3, true),
}
