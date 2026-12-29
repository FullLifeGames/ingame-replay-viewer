// Imposter opposite a Gigantamax (#259). A copy reads its target's party species (the ROM's MOVE of
// Transform), which is the Gigantamax form while the target is one: the Ditto would stand as that
// form at its usual size. The target has its own species for the length of the MOVE.
import { describe, expect, it } from 'vitest'

import { gen8SceneOf } from '../testing'
import { speciesOf } from '../tables/lookup'

const GENGAR = '|switch|p2a: Gengar|Gengar, L78, F|100/100'
const DITTO = '|switch|p1a: Ditto|Ditto, L86|261/261'
const INTO = '|-transform|p1a: Ditto|p2a: Gengar|[from] ability: Imposter'

const MOVE_LINE = '|move|p1a: Ditto|Transform|p2a: Gengar'
const BY_MOVE = '|-transform|p1a: Ditto|p2a: Gengar'

const formOn = (name: string) => ({
  op: 'formChange',
  side: 'far',
  species: speciesOf(name).number,
  look: 'none',
  lasting: false,
})

/** The ops around the Ditto's copy of a Gengar that took a Dynamax with `detail`, then `then`. */
function copied(detail: string, then: string[] = [], copy: string[] = [INTO]) {
  const { steps } = gen8SceneOf(
    GENGAR,
    '|turn|3',
    `|-start|p2a: Gengar|Dynamax|${detail}`,
    ...then,
    DITTO,
    ...copy,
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

  // The end forgets the Gigantamax, or the target would take the form again after the copy.
  it('copies by the MOVE alone once the Gigantamax has ended', () => {
    const ops = copied('Gmax', ['|-end|p2a: Gengar|Dynamax'])
    expect(ops.map(({ op }) => op)).not.toContain('formChange')
  })
})

describe('the move Transform (#271)', () => {
  it('copies a Gigantamax as its own species, which takes its form again', () => {
    expect(copied('Gmax', [], [MOVE_LINE, BY_MOVE])).toEqual([
      formOn('Gengar'),
      expect.objectContaining({ op: 'move' }),
      formOn('Gengar-Gmax'),
    ])
  })

  it('copies a plain Dynamax by the MOVE alone', () => {
    expect(copied('', [], [MOVE_LINE, BY_MOVE]).map(({ op }) => op)).not.toContain('formChange')
  })
})
