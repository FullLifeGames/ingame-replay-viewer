import { describe, expect, it } from 'vitest'

import { gridKeys, plateOf } from './live-grid'

describe('the two-column grid', () => {
  it('walks to a place by rows, then the column', () => {
    expect([0, 1, 2, 3].map(gridKeys)).toEqual([[], ['Right'], ['Down'], ['Down', 'Right']])
  })

  // Scene: a double's target screen shows the foe's row mirrored above the player's own places.
  it('counts the target screen’s four plates, the foe’s row mirrored', () => {
    expect([1, 2, -1, -2].map(plateOf)).toEqual([1, 0, 2, 3])
    expect(plateOf(undefined)).toBe(0)
  })
})
