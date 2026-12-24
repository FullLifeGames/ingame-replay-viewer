import { describe, expect, it } from 'vitest'

import { fitPicture } from './emerald-picture'

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
})

describe('the place of Emerald’s picture in the battle room (#248)', () => {
  it.each([
    // Scene: Showdown's scene, whose frame reaches 8 px under it: the bar takes 44 px.
    ['twice in the frame over the scene', { width: 640, height: 320 }, 1, box(80, 0, 480, 320)],
    ['six times in full screen', { width: 1920, height: 1036 }, 1, box(240, 38, 1440, 960)],
    ['in whole pixels of the screen', { width: 640, height: 320 }, 1.25, box(128, 32, 384, 256)],
    ['three to one on a screen of 150 %', { width: 640, height: 320 }, 1.5, box(80, 0, 480, 320)],
  ])('is %s', (_, area, ratio, place) => {
    expect(fitPicture(area, ratio)).toEqual(place)
  })

  // Scene: a small window scales Showdown's scene down.
  it('fills the place where it takes no two times', () => {
    expect(fitPicture({ width: 640, height: 312 }, 1)).toEqual(box(86, 0, 468, 312))
    expect(fitPicture({ width: 200, height: 300 }, 1)).toMatchObject({ left: 0, width: 200 })
  })

  it('keeps whole pixels at an odd rest', () => {
    const { left, top } = fitPicture({ width: 641, height: 323 }, 1)
    expect([left, top]).toEqual([80, 1])
  })
})
