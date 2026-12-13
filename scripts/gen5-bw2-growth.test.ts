import { describe, expect, it } from 'vitest'

import { GROWTH_FILES, growthFolder, growthNumbers, type GrowthInput } from './gen5-bw2-growth'
import { GROWTH_INPUT, GROWTH_SPECIES, growthJson, growthTable } from './gen5-bw2-growth.fixtures'

const SPECIES = [...GROWTH_SPECIES]
const run = (input: GrowthInput) => growthNumbers(input, SPECIES)

// Scene: the near team brings a Garchomp at level 50, and the game wants its experience (#199).
describe('growthNumbers', () => {
  it('gives each species its rate by its ID and each rate its list by level', () => {
    const { rates, exp } = run(GROWTH_INPUT)
    expect(rates).toEqual({
      garchomp: 'GROWTH_SLOW',
      mrmime: 'GROWTH_FAST',
      nidoranf: 'GROWTH_FAST',
      pikachu: 'GROWTH_FAST',
    })
    expect(Object.keys(exp)).toEqual(['GROWTH_FAST', 'GROWTH_SLOW'])
    expect(exp.GROWTH_SLOW).toHaveLength(101)
    expect(exp.GROWTH_SLOW?.[50]).toBe(5555 + 50 * 29)
  })

  // Scene: pokebw2 names the folders of Mr. Mime and Nidoran-F with an underscore.
  it('finds a folder with an underscore from the species constant', () => {
    expect(growthFolder('Mr. Mime')).toBe('mr_mime')
    expect(growthFolder('Nidoran-F')).toBe('nidoran_f')
    expect(growthFolder("Farfetch'd")).toBe('farfetchd')
    expect(GROWTH_FILES['Mr. Mime']).toBe('res/pokemon/mr_mime/data.json')
  })

  it('throws by species when its constant is not in the list', () => {
    const list = GROWTH_INPUT.speciesList?.replace('SPECIES_MR_MIME', 'SPECIES_MRMIME')
    expect(() => run({ ...GROWTH_INPUT, speciesList: list ?? '' })).toThrow(/Mr\. Mime/)
  })

  it('throws by species on a rate the table lacks', () => {
    expect(() => run({ ...GROWTH_INPUT, Pikachu: growthJson('GROWTH_ERRATIC') })).toThrow(
      /Pikachu.*GROWTH_ERRATIC/,
    )
  })

  it('throws by species on a data.json with no rate', () => {
    expect(() => run({ ...GROWTH_INPUT, Pikachu: '{"name":"x"}' })).toThrow(/Pikachu/)
  })

  it('throws by rate on a list that does not rise with the level', () => {
    expect(() => run({ ...GROWTH_INPUT, table: growthTable(100, 'GROWTH_FAST') })).toThrow(
      /GROWTH_FAST/,
    )
  })

  it('throws on a table that stops before the last level', () => {
    expect(() => run({ ...GROWTH_INPUT, table: growthTable(60) })).toThrow(/before the last level/)
  })
})
