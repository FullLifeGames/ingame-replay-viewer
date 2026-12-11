import { describe, expect, it } from 'vitest'

import { moveIdDeclarations, moveIdFaults } from './gen5-bw2-move-ids'
import { HAND_MOVE_IDS } from './gen5-derived-complete'
import { HAND_LISTS } from './gen5-hand-lists'

// Scene: a builder lists moves by hand in the backend (#195). Each such list stands generated from
// pokebw2, held to its handler in scripts/gen5-hand-lists.ts, or named with its reason, so no list
// keeps a move the pinned handlers leave out or misses one they add without a spec saying so.
describe('the hand lists of move IDs in the backend', () => {
  it('stand held to their handlers or named with their reasons', () => {
    const lists = HAND_LISTS.map(({ list }) => list)
    expect(moveIdFaults(moveIdDeclarations(), lists, HAND_MOVE_IDS)).toEqual({
      unnamed: [],
      stale: [],
    })
  })

  it('finds the lists it holds', () => {
    expect(moveIdDeclarations()).toEqual(
      expect.arrayContaining([
        'src/gen5/backend/conditions.ts PERISH_SONG',
        'src/gen5/backend/swap.ts SWAP_MOVES',
      ]),
    )
  })
})
