// The picture of Black 2's top screen alone in the battle room's frame, at both of the frame's sizes
// (#257, #268), as live-room-top.spec.ts looks at it in a window of 1600 x 900.
import { expect } from '@playwright/test'

import { outsideOf } from '../scripts/live-room-crossing.ts'
import { fitGrown } from '../src/web/addon/room-fit.ts'
import { BLACK2 } from '../src/web/addon/room-game.ts'
import { ROOM_BAR } from '../src/web/live/room-port.ts'
import { picture, sizeButton } from './live-room-large-page.ts'
import { fake } from './live-room-page.ts'
import { type RoomPlayer, topOnScene } from './live-room-showdown.ts'

/** The boxes of the picture, the bar and the frame's inside, once the core shows the top screen
 * alone. The picture stands whole in the frame. */
async function pictureBoxes(player: RoomPlayer) {
  await expect
    .poll(async () => (await fake(player.inFrame)).sets.at(-1))
    .toEqual(['melonds_screen_layout', 'Top Only'])
  const box = await player.game.locator('#game canvas').boundingBox()
  const bar = await player.game.locator('#room-bar').boundingBox()
  const area = await player.s.locator('#irv-room iframe').boundingBox()
  if (box === null || bar === null || area === null) throw new Error('no picture')
  expect(box.width / box.height).toBeCloseTo(4 / 3, 1)
  expect(outsideOf(boxOf(box), boxOf(area))).toBe(0)
  return { box, bar, area }
}

const boxOf = ({
  x,
  y,
  width,
  height,
}: {
  x: number
  y: number
  width: number
  height: number
}) => ({
  left: x,
  top: y,
  width,
  height,
})

/** In the larger frame at 1600 x 900 the picture stands at the size of the rule that the page and
 * the add-on share, here a whole multiple, under the bar (#268). */
export async function largerPicture(player: RoomPlayer): Promise<void> {
  await expect(sizeButton(player)).toHaveText('Smaller', { timeout: 60_000 })
  await expect.poll(() => picture(player, '#game canvas')).toEqual([768, 576])
  const { box, bar, area } = await pictureBoxes(player)
  const around = { bar: ROOM_BAR, ratio: 1, asked: undefined }
  const { picture: rule } = fitGrown(area, { ...BLACK2.screens, count: 1 }, around)
  expect([rule.width, rule.height]).toEqual([768, 576])
  expect(bar.y + bar.height).toBeLessThanOrEqual(box.y)
}

/** At today's size the picture fills the frame's height beside the bar. */
export async function smallerPicture(player: RoomPlayer): Promise<void> {
  await expect(sizeButton(player)).toHaveText('Larger')
  await topOnScene(player, "today's size")
  await expect.poll(async () => (await picture(player, '#game canvas'))[1]).toBeLessThan(400)
  const { box, bar, area } = await pictureBoxes(player)
  expect(box.height).toBeGreaterThanOrEqual(0.99 * area.height)
  expect(bar.x).toBeGreaterThanOrEqual(box.x + box.width)
}
