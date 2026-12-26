// The species that can only have held Transform before it copied its foe (#262), against the
// library's learnsets.
import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { transformsOnly } from './own-copy'

const imposters = Dex.species
  .all()
  .filter(({ abilities }) => Object.values(abilities).includes('Imposter'))

describe('the species with Imposter', () => {
  it('learns Transform and nothing else', async () => {
    expect(imposters.length).toBeGreaterThan(0)
    for (const { id, name } of imposters) {
      const { learnset = {} } = await Dex.learnsets.get(id)
      expect([name, Object.keys(learnset)]).toEqual([name, ['transform']])
      expect(transformsOnly(name)).toBe(true)
    }
  })

  it('is no other species that copies', () => {
    expect([transformsOnly('Mew'), transformsOnly('Smeargle')]).toEqual([false, false])
  })
})
