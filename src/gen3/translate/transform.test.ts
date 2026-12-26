// Imposter opposite a Gigantamax (#259). A copy reads its target's party species (the ROM's MOVE of
// Transform), which is the Gigantamax form while the target is one: the Ditto would stand as that
// form at its usual size. The target has its own species for the length of the MOVE.
import { describe, expect, it } from 'vitest'

import { gen8SceneOf } from '../testing'
import { speciesOf } from '../tables/lookup'

const GENGAR = '|switch|p2a: Gengar|Gengar, L78, F|100/100'
const DITTO = '|switch|p1a: Ditto|Ditto, L86|261/261'
const INTO = '|-transform|p1a: Ditto|p2a: Gengar|[from] ability: Imposter'

const formOn = (name: string) => ({
  op: 'formChange',
  side: 'far',
  species: speciesOf(name).number,
  look: 'none',
  lasting: false,
})

/** The ops from a Gengar's Dynamax with `detail` to the Ditto that copies it. */
function copied(detail: string) {
  const { steps } = gen8SceneOf(
    GENGAR,
    '|turn|3',
    `|-start|p2a: Gengar|Dynamax|${detail}`,
    DITTO,
    INTO,
  )
  const ops = steps.filter((step) => typeof step !== 'string')
  const move = ops.findIndex(({ op }) => op === 'move')
  return ops.slice(move - 1, move + 2)
}

describe('Imposter (#259)', () => {
  it('copies a Gigantamax as its own species, which takes its form again', () => {
    expect(copied('Gmax')).toEqual([
      formOn('Gengar'),
      expect.objectContaining({ op: 'move' }),
      formOn('Gengar-Gmax'),
    ])
  })

  it('copies a plain Dynamax by the MOVE alone', () => {
    expect(copied('').map(({ op }) => op)).not.toContain('formChange')
  })
})
