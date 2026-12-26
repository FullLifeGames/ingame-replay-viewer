import { describe, expect, it } from 'vitest'

import { ROOM_BAR } from '../live/room-port'
import { buttonPlace, cutAbove, fitScreens, fitTop, placeRoom, standFor } from './room-place'
import type { Box, RoomView, Screens } from './room-place'

const BOTH: Screens = { count: 2, width: 256, height: 192 }
const ONE: Screens = { count: 1, width: 240, height: 160 }

const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  width,
  height,
})

/** Showdown's old client in a window 1600 px wide: the room's left column and its scene. */
const view = (height = 900, more: Partial<RoomView> = {}): RoomView => ({
  scene: box(0, 56, 640, 360),
  room: box(0, 56, 640, height - 56),
  window: { width: 1600, height },
  bar: 32,
  begun: true,
  screens: BOTH,
  ...more,
})

/** The picture of the screens inside the frame's area below the bar, and that area. */
function shown(at: RoomView) {
  const placed = placeRoom(at)
  if (placed === undefined) throw new Error('the frame is hidden')
  const area = { width: placed.frame.width, height: placed.frame.height - at.bar }
  return { area, ...fitScreens(area, at.screens) }
}

describe('where the frame stands', () => {
  it('ends at the foot of the scene before the lead, so the lead buttons stay in reach', () => {
    expect(placeRoom(view(900, { begun: false }))).toEqual({
      frame: box(0, 56, 640, 360),
      layout: 'side',
    })
  })

  it('reaches the foot of the room once the battle began', () => {
    expect(placeRoom(view())).toEqual({ frame: box(0, 56, 640, 844), layout: 'stacked' })
  })

  it('ends at the foot of the window when the room reaches past it', () => {
    const placed = placeRoom(view(700, { room: box(0, 56, 640, 844) }))
    expect(placed?.frame).toEqual(box(0, 56, 640, 644))
  })

  it('gives both screens side by side in a room 500 px high', () => {
    expect(placeRoom(view(500))).toEqual({ frame: box(0, 56, 640, 444), layout: 'side' })
  })

  it('stays on the scene alone when the user chooses the screens beside each other', () => {
    expect(placeRoom(view(), 'beside')).toEqual({ frame: box(0, 56, 640, 360), layout: 'side' })
  })

  it('keeps the place of a scene that the new client scaled to 270 px of height', () => {
    const scene = box(12, 90, 480, 270)
    const room = box(12, 90, 480, 700)
    expect(placeRoom(view(900, { scene, room, begun: false }))?.frame).toEqual(scene)
    expect(placeRoom(view(900, { scene, room }))?.frame).toEqual(box(12, 90, 480, 700))
  })

  // Showdown's controls stand 10 px under the scene (old client's `client.css`, new client's
  // `panel-battle.tsx`). The frame may take 8 of them: 368 px, less the border of 2 px on each side
  // (room-css.ts) and the bar of 44 px, leave 320 px, twice the GBA's 160 lines.
  it('reaches 8 px under a scene of full width for one screen, and no more once begun', () => {
    for (const begun of [false, true]) {
      const placed = placeRoom(view(900, { screens: ONE, bar: ROOM_BAR, begun }))
      expect(placed?.frame).toEqual(box(0, 56, 640, 368))
      expect((placed?.frame.height ?? 0) - 2 * 2 - ROOM_BAR).toBe(2 * ONE.height)
    }
  })

  it('keeps the foot of a smaller scene for one screen, and the window’s foot', () => {
    const scene = box(12, 90, 480, 270)
    expect(placeRoom(view(900, { scene, screens: ONE }))?.frame).toEqual(scene)
    expect(placeRoom(view(420, { screens: ONE }))?.frame).toEqual(box(0, 56, 640, 364))
  })

  it.each([
    ['no scene', undefined],
    ['a scene of a room out of sight', box(0, 0, 0, 0)],
    ['a scene below the window', box(0, 950, 640, 360)],
  ])('hides with %s', (_, scene) => {
    expect(placeRoom(view(900, { scene }))).toBeUndefined()
  })
})

it('tells how much of the frame lies above its room', () => {
  expect(cutAbove(box(0, 56, 640, 360), box(0, 56, 640, 844))).toBe(0)
  expect(cutAbove(box(0, 400, 640, 360), box(0, 56, 640, 844))).toBe(0)
  expect(cutAbove(box(0, -44, 640, 360), box(0, 56, 640, 844))).toBe(100)
})

describe('the screens inside the frame', () => {
  it.each([
    [900, 'stacked'],
    [700, 'stacked'],
    [500, 'side'],
  ])('show whole and in their aspect at %i px of window height', (height, layout) => {
    const { area, picture, layout: got } = shown(view(height))
    const [columns, rows] = layout === 'side' ? [2, 1] : [1, 2]
    expect(got).toBe(layout)
    expect(picture.width / picture.height).toBeCloseTo((columns * 256) / (rows * 192))
    expect(picture.left).toBeGreaterThanOrEqual(0)
    expect(picture.top).toBeGreaterThanOrEqual(0)
    expect(picture.left * 2 + picture.width).toBeCloseTo(area.width)
    expect(picture.top * 2 + picture.height).toBeCloseTo(area.height)
    // The largest size that fits: one side of the area is used up.
    expect(Math.min(picture.left, picture.top)).toBeCloseTo(0)
  })

  it('takes the layout with the larger screens, and stacked on a tie', () => {
    expect(fitScreens({ width: 640, height: 481 }, BOTH).layout).toBe('stacked')
    expect(fitScreens({ width: 640, height: 480 }, BOTH).layout).toBe('stacked')
    expect(fitScreens({ width: 640, height: 479 }, BOTH).layout).toBe('side')
  })

  it('centres one screen', () => {
    const { layout, picture } = fitScreens({ width: 640, height: 328 }, ONE)
    expect(layout).toBe('stacked')
    expect([picture.left, picture.top, picture.width, picture.height].map(Math.round)).toEqual([
      74, 0, 492, 328,
    ])
  })
})

// Scene: Showdown's turn number stands at the scene's top left and reaches to about 200 of its 640,
// and the foe's HP bar begins at about 320 (measured on the pictures of 24.12.2026).
describe('where both screens stand by the player and the window', () => {
  const stand = (width: number, height: number, chosen?: 'side' | 'stacked') =>
    standFor({ window: { width, height }, buttons: 'under', chosen })

  it.each([
    [1920, 945, 'beside'],
    [1536, 729, 'beside'],
    [1280, 585, 'beside'],
    [960, 945, 'over'],
    [768, 729, 'over'],
    [640, 585, 'over'],
    // Exactly 4:3 is not wider than it.
    [1200, 900, 'over'],
  ])('in a window %i x %i: %s', (width, height, way) => {
    expect(stand(width, height)).toBe(way)
  })

  it('takes the player’s own choice over the window’s shape', () => {
    expect(stand(768, 729, 'side')).toBe('beside')
    expect(stand(1920, 945, 'stacked')).toBe('over')
  })

  it('stays over the buttons’ place where Showdown draws them into the scene', () => {
    for (const chosen of [undefined, 'side', 'stacked'] as const) {
      const window = { width: 1920, height: 945 }
      expect(standFor({ window, buttons: 'inside', chosen })).toBe('over')
    }
  })

  it('ends the frame beside each other above a chat that begins under the scene', () => {
    const placed = placeRoom(view(900, { under: -2 }), 'beside')
    expect(placed?.frame).toEqual(box(0, 56, 640, 358))
  })

  it('keeps the layout that is asked for, though the other one is larger', () => {
    const area = { width: 636, height: 800 }
    expect(fitScreens(area, BOTH).layout).toBe('stacked')
    expect(fitScreens(area, BOTH, 'side')).toEqual({
      layout: 'side',
      picture: box(0, 280.75, 636, 238.5),
    })
  })
})

describe('the button over the scene', () => {
  it('stands right of the turn number and leaves the foe’s HP bar free', () => {
    expect(buttonPlace(box(0, 56, 640, 360))).toEqual({ left: 200, top: 66, scale: 1 })
  })

  it.each([
    [480, { left: 162, top: 97.5, scale: 0.75 }],
    [320, { left: 112, top: 95, scale: 0.5 }],
  ])('moves and shrinks with a scene %i px wide', (width, place) => {
    expect(buttonPlace(box(12, 90, width, (width * 9) / 16))).toEqual(place)
  })

  it('grows no larger than at the scene’s own size', () => {
    expect(buttonPlace(box(0, 0, 1280, 720))).toEqual({ left: 400, top: 20, scale: 1 })
  })
})

// One screen above Showdown's buttons (#257): the frame's bar goes where it costs the picture
// least.
describe('the top screen alone in the frame', () => {
  const TOP: Screens = { ...BOTH, count: 1 }
  const fit = (width: number, height: number) => fitTop({ width, height }, TOP, ROOM_BAR)

  it('takes the whole height with the bar beside it on a scene of full width', () => {
    const { bar, picture } = fit(636, 364)
    expect(bar).toBe('beside')
    expect(Math.floor(picture.width)).toBe(485)
    expect(picture).toMatchObject({ left: 0, top: 0, height: 364 })
  })

  it('keeps the bar beside it on a scene that the client scaled a little', () => {
    expect(fit(516, 288)).toEqual({ bar: 'beside', picture: box(0, 0, 384, 288) })
  })

  it('has the bar above it where the strip beside it would be too narrow for the buttons', () => {
    const { bar, picture } = fit(396, 221)
    expect(bar).toBe('above')
    expect(picture).toEqual(box(80, 0, 236, 177))
  })
})
