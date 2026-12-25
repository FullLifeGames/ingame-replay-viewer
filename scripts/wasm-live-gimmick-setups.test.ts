// The battles of the module's runs of the gimmicks (#252): their formats allow what they play.
import { TeamValidator } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { DYNAMAX_FORMAT, GEN8_FAR, GEN8_NEAR, GIMMICK_SETUPS } from './wasm-live-gimmick-setups.ts'

describe('the battles of the gimmick runs (#252)', () => {
  it.each(GIMMICK_SETUPS.filter(([name]) => name !== 'dynamax'))(
    '%s brings teams that its format allows',
    (_, { format = '', teams }) => {
      const validator = new TeamValidator(format)
      for (const team of Object.values(teams)) {
        expect(validator.validateTeam(structuredClone([...team]))).toBeNull()
      }
    },
  )

  // Scene: Charizard has the Gigantamax factor, so its Fire moves are G-Max Wildfire.
  it('plays Dynamax in Gen 8 without its clause, with a Gigantamax', () => {
    const validator = new TeamValidator(DYNAMAX_FORMAT)
    for (const team of [GEN8_NEAR, GEN8_FAR]) {
      expect(validator.validateTeam(structuredClone([...team]))).toBeNull()
    }
    expect(GEN8_NEAR[0]).toMatchObject({ species: 'Charizard', gigantamax: true })
  })
})
