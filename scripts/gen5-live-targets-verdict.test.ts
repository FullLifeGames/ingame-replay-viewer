import { describe, expect, it } from 'vitest'

import { type Asked, runFault } from './gen5-live-targets-verdict'

// Scene: the live run of the targets (#230) taps RUN at a double's first screen and declines the
// question behind it with B. The verdict comes from what the client answered and from how much of
// the lower screen differs from the menu's.
const DECLINED: Asked = { answered: false, opened: 0.9, left: 0.01, handed: 0 }

describe('runFault', () => {
  it('finds no fault where a question opened and B led back to the menu', () => {
    expect(runFault(DECLINED)).toBeUndefined()
  })

  it.each<[string, Partial<Asked>, RegExp]>([
    [
      'the tap met another element',
      { inTheWay: 'button.x lies over' },
      /reach RUN: button\.x lies/,
    ],
    ['the client answered at once', { answered: true }, /answered RUN with no question/],
    ['the screen stood as before', { opened: 0.05 }, /no question opened/],
    ['B left the question open', { left: 0.9 }, /did not lead back/],
    ['a choice went out', { handed: 1 }, /handed out 1 choice/],
    ['a frame is missing', { opened: undefined }, /no frame/],
    ['the frame after B is missing', { left: undefined }, /no frame/],
  ])('names the fault where %s', (_, change, fault) => {
    expect(runFault({ ...DECLINED, ...change })).toMatch(fault)
  })
})
