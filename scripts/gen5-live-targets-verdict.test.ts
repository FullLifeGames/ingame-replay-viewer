import { describe, expect, it } from 'vitest'

import { menuScenes, runFault, type RunTap } from './gen5-live-targets-verdict'

// Scene: the live run of the targets (#230) taps RUN at a double's first screen. Black 2 says that
// there is no running from a Trainer battle and opens the menu again by itself. The verdict comes
// from what the client answered and from how much of the lower screen differs from the menu's.
const REFUSED: RunTap = { answered: false, closed: 0.9, left: 0.01, handed: 0 }

describe('runFault', () => {
  it("finds no fault where the menu closed for the game's line and came back", () => {
    expect(runFault(REFUSED)).toBeUndefined()
  })

  it.each<[string, Partial<RunTap>, RegExp]>([
    [
      'the tap met another element',
      { inTheWay: 'button.x lies over' },
      /reach RUN: button\.x lies/,
    ],
    ['the client answered at once', { answered: true }, /answered RUN with an action/],
    ['the screen stood as before', { closed: 0.05 }, /menu stayed/],
    ['the menu did not come back', { left: 0.9 }, /did not come back/],
    ['a choice went out', { handed: 1 }, /handed out 1 choice/],
    ['a frame is missing', { closed: undefined }, /no frame/],
    ['the frame of the open menu is missing', { left: undefined }, /no frame/],
  ])('names the fault where %s', (_, change, fault) => {
    expect(runFault({ ...REFUSED, ...change })).toMatch(fault)
  })
})

// Scene: the clients' copies of both near and both far Pokémon in front, at a menu of the four turns
// with Transform (#272).
const copies = (...turned: boolean[]) => turned.map((transformed) => ({ transformed }))
const HELD = { moves: true, copies: true }

describe('menuScenes', () => {
  it('meets both scenes where the Mew and a foe turned and the game holds them so', () => {
    expect(menuScenes(copies(true, false, true, false), HELD)).toEqual([
      'twoPictures',
      'copiedMenu',
    ])
  })

  it('meets the menu alone once the foe left', () => {
    expect(menuScenes(copies(true, false, false, false), HELD)).toEqual(['copiedMenu'])
  })

  it.each([
    ['nothing turned yet', copies(false, false, false, false), HELD],
    [
      'the game holds other moves and copies',
      copies(true, false, true, false),
      {
        moves: false,
        copies: false,
      },
    ],
  ])('meets none where %s', (_, clients, held) => {
    expect(menuScenes(clients, held)).toEqual([])
  })

  it('meets no picture where the copies differ from the simulator', () => {
    const held = { moves: true, copies: false }
    expect(menuScenes(copies(true, false, true, false), held)).toEqual(['copiedMenu'])
  })
})
