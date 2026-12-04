import { describe, expect, it } from 'vitest'

import { gen5 } from '../src/gen5/backend/names'
import { checkFormRecord } from './gen5-bw2-form-records'
import {
  FORM_FILES,
  formNumbers,
  type FormInput,
  gen5FormeOrders,
  type SpeciesFormes,
} from './gen5-bw2-forms'
import {
  dataJson,
  FORM_INPUT,
  FORM_ORDER,
  FORM_RECORDS,
  formsJson,
  recordJson,
} from './gen5-bw2-forms.fixtures'

/** FORM_ORDER with one species' formes replaced. */
const reordered = (species: string, formes: SpeciesFormes['formes']): SpeciesFormes[] =>
  FORM_ORDER.map((order) => (order.species === species ? { species, formes } : order))

const LANDORUS = FORM_ORDER.find(({ species }) => species === 'Landorus')?.formes ?? {}
const THERIAN = LANDORUS['Landorus-Therian'] ?? expect.fail('FORM_ORDER has no Landorus-Therian')

// Scene: a replay names a forme such as Landorus-Therian, and Black 2 draws it by its form (#140).
describe('formNumbers', () => {
  it("gives each forme its place in its species' order", () => {
    expect(formNumbers(FORM_INPUT, FORM_ORDER)).toEqual({
      'Landorus-Spring': 1,
      'Landorus-Summer': 2,
      'Landorus-Therian': 3,
      'Rotom-Bell': 1,
      'Rotom-Kite': 2,
      'Rotom-Drum': 3,
      'Rotom-Horn': 4,
      'Rotom-Clock': 5,
      'Rotom-Lamp': 6,
      'Rotom-Heat': 7,
      'Rotom-Wash': 8,
      'Keldeo-Calm': 1,
      'Keldeo-Resolute': 2,
      'Arceus-Fire': 1,
      'Arceus-Water': 2,
    })
  })

  // Scene: a pin that adds or drops a form leaves @pkmn's order and the game's count apart.
  it('fails by species name on a count other than its Gen 5 formes', () => {
    const files = { ...FORM_INPUT, Rotom: dataJson(10) }
    expect(() => formNumbers(files, FORM_ORDER)).toThrow(
      "Rotom: pokebw2 counts other forms than the formes of @pkmn's gen5 data",
    )
  })

  it("fails by forme name on a forme past its species' count", () => {
    const formes = { ...LANDORUS, 'Landorus-Therian': { ...THERIAN, place: 4 } }
    expect(() => formNumbers(FORM_INPUT, reordered('Landorus', formes))).toThrow(
      'Landorus-Therian lies at or past the count of forms pokebw2 gives Landorus',
    )
  })

  // Scene: @pkmn's order and the game's records disagree, but for Arceus, whose forms change its
  // palette alone and have no record.
  it('fails by forme name on a forme whose data differs and whose form has no record, and lets a palette species pass', () => {
    const records = formsJson(FORM_RECORDS.filter(([species]) => species !== 'SPECIES_LANDORUS'))
    expect(() => formNumbers({ ...FORM_INPUT, records }, FORM_ORDER)).toThrow(
      'Landorus-Therian differs from Landorus, and res/pokemon/forms.json lists no record of its form',
    )
    expect(() => formNumbers({ ...FORM_INPUT, Arceus: dataJson(3) }, FORM_ORDER)).toThrow(
      'Arceus-Fire differs from Arceus, and res/pokemon/forms.json lists no record of its form',
    )
    expect(formNumbers(FORM_INPUT, FORM_ORDER)).toMatchObject({ 'Arceus-Water': 2 })
  })

  it("fails by constant name on a record of a species @pkmn's Gen 5 data gives no formes", () => {
    const records = formsJson([...FORM_RECORDS, ['SPECIES_PIKACHU', 1]])
    expect(() => formNumbers({ ...FORM_INPUT, records }, FORM_ORDER)).toThrow(
      "res/pokemon/forms.json lists a record of SPECIES_PIKACHU, a species without formes in @pkmn's gen5 data",
    )
  })

  it('fails by constant name on a record at a place where no forme sits', () => {
    const records = formsJson([...FORM_RECORDS, ['SPECIES_KELDEO', 0]])
    expect(() => formNumbers({ ...FORM_INPUT, records }, FORM_ORDER)).toThrow(
      "res/pokemon/forms.json lists a record of SPECIES_KELDEO where @pkmn's gen5 data has no forme",
    )
  })

  // Scene: a file that the pin moved or emptied fails by its name, before a forme gets a form.
  it('fails by file name on a text that is no JSON or lacks its keys', () => {
    expect(() => formNumbers({ ...FORM_INPUT, records: '[' }, FORM_ORDER)).toThrow(
      'res/pokemon/forms.json is no JSON',
    )
    expect(() => formNumbers({ ...FORM_INPUT, records: '{}' }, FORM_ORDER)).toThrow(
      'res/pokemon/forms.json is no list of pairs of a species constant and a form',
    )
    expect(() => formNumbers({ ...FORM_INPUT, Keldeo: '{"forms":{}}' }, FORM_ORDER)).toThrow(
      "Keldeo's data.json has no forms.count",
    )
    const lacking = Object.fromEntries(
      Object.entries(FORM_INPUT).filter(([role]) => role !== 'Keldeo'),
    )
    expect(() => formNumbers(lacking, FORM_ORDER)).toThrow(
      'the forms reader has no data.json of Keldeo',
    )
  })
})

// Scene: the generator learns from @pkmn which species carry formes and where each forme sits, so
// it reads the data.json of those species alone and no species name is typed by hand.
// Scene: a new pin or a new @pkmn puts two formes of a species in another order, and Black 2 would
// draw Rotom-Wash for Rotom-Heat (#158).
describe("formNumbers on the formes' records", () => {
  /** The error of FORM_INPUT with `changed` texts. */
  const failing = (changed: FormInput) => {
    try {
      formNumbers({ ...FORM_INPUT, ...changed }, FORM_ORDER)
    } catch (error) {
      return (error as Error).message
    }
    return 'no error'
  }

  it('fails by forme name on two records that changed places', () => {
    const swapped = {
      'Rotom-Heat': FORM_INPUT['Rotom-Wash'] ?? '',
      'Rotom-Wash': FORM_INPUT['Rotom-Heat'] ?? '',
    }
    expect(failing(swapped)).toBe(
      "Rotom-Heat: the record at its form has other types than @pkmn's gen5 data",
    )
  })

  it.each([
    ['types', recordJson(['BUG', 'BUG'], ['LEVITATE', 'RUN_AWAY', 'RAIN_DISH'], 500)],
    ['abilities', recordJson(['BUG', 'FIRE'], ['LEVITATE', 'RUN_AWAY', 'NONE'], 500)],
    ['stats', recordJson(['BUG', 'FIRE'], ['LEVITATE', 'RUN_AWAY', 'RAIN_DISH'], 501)],
  ])('fails by forme name on a record with other %s', (role, text) => {
    expect(failing({ 'Rotom-Heat': text })).toBe(
      `Rotom-Heat: the record at its form has other ${role} than @pkmn's gen5 data`,
    )
  })

  // Scene: the sparse checkout lacks the file of a record that forms.json lists.
  it('fails by forme name on a listed record without a file or without its keys', () => {
    expect(failing({ 'Rotom-Heat': '' })).toBe(
      'Rotom-Heat: res/pokemon/forms.json lists its record, and the checkout has no file of it',
    )
    expect(failing({ 'Rotom-Heat': '{}' })).toBe(
      'Rotom-Heat: its record lacks types, abilities, hidden_ability or base_stats',
    )
  })

  // Scene: the game's record of a form that a battle alone brings holds its species' abilities, and
  // @pkmn gives Darmanitan's Zen Mode another one.
  it('fails by forme name on a battle-only form with other abilities than its species', () => {
    const zen = gen5FormeOrders().find(({ species }) => species === 'Darmanitan')
    const data = zen?.formes['Darmanitan-Zen']?.data
    const stats = FORM_ORDER[0]?.formes['Landorus-Therian']?.data.stats
    if (!data || !stats) throw new Error('the formes lack Darmanitan-Zen or Landorus-Therian')
    const check = (abilities: [string, string, string]) => () => {
      const record = recordJson(['FIRE', 'PSYCHIC'], abilities, 700)
      checkFormRecord('Darmanitan-Zen', { ...data, stats }, record)
    }
    expect(check(['SHEER_FORCE', 'NONE', 'ZEN_MODE'])).not.toThrow()
    expect(check(['ZEN_MODE', 'NONE', 'NONE'])).toThrow(
      "Darmanitan-Zen: the record at its form has other abilities than @pkmn's gen5 data",
    )
  })
})

describe('gen5FormeOrders', () => {
  const orders = gen5FormeOrders()
  const of = (species: string) => orders.find((order) => order.species === species)?.formes
  const placeIn = (species: string, name: string) =>
    gen5.species.get(species)?.formeOrder?.findIndex((forme) => forme === name)

  it("gives each forme its place in its base species' formeOrder, and whether its data differs", () => {
    expect(of('Landorus')).toMatchObject({
      'Landorus-Therian': { place: placeIn('Landorus', 'Landorus-Therian'), ownData: true },
    })
    expect(of('Keldeo')?.['Keldeo-Resolute']).toMatchObject({
      place: placeIn('Keldeo', 'Keldeo-Resolute'),
      ownData: false,
    })
  })

  it('leaves out a forme of a later generation and a species without Gen 5 formes', () => {
    expect(Object.keys(of('Darmanitan') ?? {})).toEqual(['Darmanitan-Zen'])
    expect(of('Pikachu')).toBeUndefined()
    expect(orders.every(({ formes }) => Object.keys(formes).length > 0)).toBe(true)
  })

  // FORM_INPUT holds the data.json of FORM_ORDER's species alone, so @pkmn's order asks for more.
  it("is formNumbers' order when none is handed in", () => {
    expect(() => formNumbers(FORM_INPUT)).toThrow('the forms reader has no data.json of')
  })
})

describe('FORM_FILES', () => {
  it("names forms.json, each species' data.json by the species' ID and each forme's record by its place", () => {
    expect(FORM_FILES.records).toBe('res/pokemon/forms.json')
    expect(FORM_FILES.Landorus).toBe('res/pokemon/landorus/data.json')
    expect(Object.keys(FORM_FILES)).toEqual([
      'records',
      ...gen5FormeOrders().map(({ species }) => species),
      ...gen5FormeOrders().flatMap(({ formes }) => Object.keys(formes)),
    ])
    const { place } = gen5FormeOrders().find(({ species }) => species === 'Landorus')?.formes[
      'Landorus-Therian'
    ] ?? { place: NaN }
    expect(FORM_FILES['Landorus-Therian']).toBe(`res/pokemon/landorus/form_${String(place)}.json`)
  })
})
