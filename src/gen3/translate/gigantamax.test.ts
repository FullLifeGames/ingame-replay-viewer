// Which Gigantamax form a species takes (#259). The numbers are the pinned header's constants
// (`include/constants/species.h`), written out so that no lookup under test gives them.
import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { speciesOf } from '../tables/lookup'
import { gigantamaxFormOf } from './gigantamax'

describe('the Gigantamax form of a species (#259)', () => {
  it.each([
    ['Urshifu', 'SPECIES_URSHIFU_SINGLE_STRIKE_GMAX', 1521],
    ['Urshifu-Rapid-Strike', 'SPECIES_URSHIFU_RAPID_STRIKE_GMAX', 1522],
    ['Toxtricity', 'SPECIES_TOXTRICITY_AMPED_GMAX', 1513],
    ['Toxtricity-Low-Key', 'SPECIES_TOXTRICITY_LOW_KEY_GMAX', 1514],
  ])('of %s is %s', (species, _, number) => {
    expect(gigantamaxFormOf(species)).toBe(number)
  })

  it('is in the game for every Gigantamax that @pkmn names', () => {
    const forms = Dex.species.all().filter(({ forme }) => forme.endsWith('Gmax'))
    expect(forms.length).toBeGreaterThan(30)
    expect(forms.filter(({ name }) => speciesOf(name).fallback !== undefined)).toEqual([])
  })
})
