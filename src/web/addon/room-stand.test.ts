// How far a frame that leaves Showdown's buttons free reaches under the scene (#257, #260): one rule
// for Emerald's screen, Black 2's top screen and both of Black 2's beside each other.
import { describe, expect, it } from 'vitest'

import type { Screens } from './room-place'
import { BLACK2, EMERALD } from './room-game'
import { reachOf, screensOf } from './room-stand'

const scene = (width: number) => ({ left: 0, top: 56, width, height: (width * 9) / 16 })
const FULL = { scene: scene(640) }
const SCALED = { scene: scene(480) }
/** A chat with the controls right under the scene, as in half a screen of the new client. */
const FLUSH = { scene: scene(640), flush: true }

const ONE: readonly (readonly [string, Screens])[] = [
  ['Emerald’s screen', screensOf(EMERALD.screens, undefined)],
  ['Black 2’s top screen', screensOf(BLACK2.screens, 'top')],
]

describe.each(ONE)('the reach under the scene of %s', (_, screens) => {
  it.each([
    ['7 px at a scene of full width', FULL, 7],
    ['none at a scaled one', SCALED, 0],
    ['2 px into it where the chat begins right under it', FLUSH, -2],
  ])('is %s', (_name, sight, reach) => {
    expect(reachOf(screens, sight)).toBe(reach)
  })
})

describe('the reach under the scene of both screens', () => {
  const both = screensOf(BLACK2.screens, 'both')

  it('is none beside each other, less where the chat begins right there', () => {
    expect(reachOf(both, FULL, 'beside')).toBe(0)
    expect(reachOf(both, FLUSH, 'beside')).toBe(-2)
  })

  it('is left to the frame’s own rule over the buttons’ place', () => {
    expect(reachOf(both, FULL, 'over')).toBeUndefined()
    expect(reachOf(both, FULL)).toBeUndefined()
  })
})
