// The place of a Pokémon among its side's active Pokémon (#157), in a module that plain Node
// loads for Black 2's run scripts (#167).
import { describe, expect, it } from 'vitest'

import { placeOf } from './places'

describe('placeOf', () => {
  it('gives a single its one place and a double its left and right', () => {
    expect(placeOf({ side: 'near', index: 2 })).toBe(0)
    expect(placeOf({ side: 'far', index: 0, position: 'left' })).toBe(0)
    expect(placeOf({ side: 'far', index: 1, position: 'right' })).toBe(1)
  })
})
