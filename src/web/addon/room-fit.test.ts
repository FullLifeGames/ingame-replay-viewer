import { describe, expect, it } from 'vitest'

import { fitGrown } from './room-fit'
import { BLACK2, EMERALD } from './room-game'
import type { Screens } from './room-place'

const TOP: Screens = { ...BLACK2.screens, count: 1 }
const fit = (width: number, height: number, ratio = 1, screens = TOP) =>
  fitGrown({ width, height }, screens, { bar: 44, ratio })

describe('the picture in the frame that the add-on made larger (#268)', () => {
  it('takes the whole multiple that the frame was made for', () => {
    expect(fit(768, 620)).toEqual({
      bar: 'above',
      picture: { left: 0, top: 0, width: 768, height: 576 },
    })
  })

  // The frame is as wide as the scene at least, and the strip beside the picture holds no bar.
  it('centres it in a wider frame, and keeps the bar above', () => {
    expect(fit(636, 428)).toEqual({
      bar: 'above',
      picture: { left: 62, top: 0, width: 512, height: 384 },
    })
  })

  // Scene: a monitor at 125 %. 2.4 CSS pixels are three of its own.
  it.each([460, 461, 462])('counts in the monitor’s pixels in a page %i px high', (height) => {
    const { bar, picture } = fit(735, height, 1.25)
    expect(bar).toBe('beside')
    expect(picture.left).toBe(0)
    expect(picture.width).toBeCloseTo(614.4)
    expect(picture.height).toBeCloseTo(460.8)
  })

  it('takes the largest picture in a frame made for no whole multiple', () => {
    expect(fit(717, 522, 1, EMERALD.screens)).toMatchObject({
      picture: { width: 717, height: 478 },
    })
  })

  // Scene: a monitor at 125 %, whose browser draws the frame's border thinner than it says, so the
  // page is a pixel higher than the add-on reckoned. The strip beside then lacks half a pixel.
  it('keeps the bar beside in a page a pixel larger than its frame was made for', () => {
    const { bar, picture } = fit(637, 345, 1.25, EMERALD.screens)
    expect([bar, Math.round(picture.width), Math.round(picture.height)]).toEqual([
      'beside',
      517,
      345,
    ])
  })

  it('keeps both screens in the layout that is asked for', () => {
    const both = BLACK2.screens
    const area = { width: 1024, height: 428 }
    const around = { bar: 44, ratio: 1, asked: 'side' } as const
    expect(fitGrown(area, both, around).picture).toEqual({
      left: 0,
      top: 0,
      width: 1024,
      height: 384,
    })
  })

  // Scene: the page heard that the frame grew, and the frame went back to today's size since.
  it('is today’s in today’s frame', () => {
    const { bar, picture } = fit(636, 363)
    expect([bar, Math.floor(picture.width), picture.height]).toEqual(['beside', 484, 363])
  })
})
