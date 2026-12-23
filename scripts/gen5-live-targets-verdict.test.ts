import { describe, expect, it } from 'vitest'

import { runFault, type RunTap } from './gen5-live-targets-verdict'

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
