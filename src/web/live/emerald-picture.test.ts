import { describe, expect, it } from 'vitest'

import { fitPicture } from './emerald-picture'
import { ROOM_BAR } from './room-port'

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
})

const above = (left: number, top: number, width: number, height: number) => ({
  bar: 'above',
  picture: box(left, top, width, height),
})
const beside = (top: number, width: number, height: number) => ({
  bar: 'beside',
  picture: box(0, top, width, height),
})
/** The picture in a frame's page of `area`, whose bar takes 44 px above the picture. */
const fit = (width: number, height: number, ratio = 1) =>
  fitPicture({ width, height }, ratio, ROOM_BAR)

describe('the place of Emerald’s picture in the battle room (#248)', () => {
  // The place is that in the stage, the part of the page that the bar leaves.
  it.each([
    ['twice with the bar above it', fit(640, 364), above(80, 0, 480, 320)],
    ['six times in full screen', fit(1920, 1080), above(240, 38, 1440, 960)],
    ['in whole pixels of the screen', fit(640, 364, 1.25), above(128, 32, 384, 256)],
    ['three to one on a screen of 150 %', fit(640, 364, 1.5), above(80, 0, 480, 320)],
  ])('is %s', (_, got, place) => {
    expect(got).toEqual(place)
  })

  // Scene: the frame over a scene of full width reaches 7 px under it, or ends 2 px short of it
  // above a chat, and the bar above would leave no two times.
  it.each([
    [636, 363, 21],
    [636, 354, 17],
    [636, 350, 15],
  ])('takes twice with the bar beside it in a page of %i x %i', (width, height, top) => {
    expect(fit(width, height)).toEqual(beside(top, 480, 320))
  })

  // Scene: a small window scales Showdown's scene down.
  it('fills the place above where neither way takes two times', () => {
    expect(fit(400, 356)).toMatchObject({ bar: 'above', picture: { left: 0, width: 400 } })
    expect(fit(200, 344)).toMatchObject({ bar: 'above', picture: { left: 0, width: 200 } })
  })

  it('keeps the bar above where the strip beside it would be under 120 px', () => {
    expect(fit(599, 344).bar).toBe('above')
    expect(fit(600, 344).bar).toBe('beside')
  })

  it('keeps whole pixels at an odd rest', () => {
    const { left, top } = fit(641, 367).picture
    expect([left, top]).toEqual([80, 1])
  })
})
