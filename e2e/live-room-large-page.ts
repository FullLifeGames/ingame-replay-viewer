// What the specs of the larger battle in Showdown's battle room share (#268): what of Showdown's our
// frame covers, the picture's size, the size button and a battle started with Black 2.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page } from '@playwright/test'

import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { outsideOf, overlapOf } from '../scripts/live-room-crossing.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { pickFile } from './live-room-page.ts'
import { button, type RoomPlayer } from './live-room-showdown.ts'
import type { RoomStack } from './live-room-stack.ts'

const FRAMES = process.env.LIVE_ROOM_FRAMES
/** Showdown's chat and its list of users, which the frame must leave free. */
const CHAT_PARTS =
  '.battle-log, .battle-log-add, .chat-log-add, .battle-userlist, .userlist, .textbox'

export async function shoot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  const browser = page.context().browser()?.browserType().name() ?? 'browser'
  await page.screenshot({ path: join(FRAMES, `${browser}-large-${name}.png`) })
}

/** Runs in Showdown's page: the parts at `selector` in the room that show and cross our frame. */
function partsUnder(
  [room, selector]: readonly [string, string],
  overlap: (a: Box, b: Box) => number,
): string[] {
  interface Shown {
    readonly className: string
    readonly textContent: string
    getBoundingClientRect(): Box
    getClientRects(): { readonly length: number }
  }
  const { document, innerHeight } = globalThis as unknown as {
    document: {
      querySelector(selector: string): Shown | null
      querySelectorAll(selector: string): Iterable<Shown>
    }
    innerHeight: number
  }
  const frame = document.querySelector('#irv-room')?.getBoundingClientRect()
  const parts = [...document.querySelectorAll(`#room-${room} :is(${selector})`)].filter(
    (each) => each.getClientRects().length > 0 && each.getBoundingClientRect().top < innerHeight,
  )
  if (frame === undefined || parts.length === 0) return ['no frame, or none of the parts']
  return parts.flatMap((each) => {
    const over = overlap(each.getBoundingClientRect(), frame)
    const name = each.className || each.textContent.trim()
    return over > 0 ? [`${name} (${over.toFixed(2)} px)`] : []
  })
}

export const under = ({ s, room }: RoomPlayer, selector: string) =>
  s.evaluate<string[]>(
    `(${partsUnder.toString()})(${JSON.stringify([room, selector])}, ${overlapOf.toString()})`,
  )

/** How far Showdown's scene in the room stands out round our frame. */
async function sceneOut({ s, room }: RoomPlayer): Promise<number> {
  const scene = await s.locator(`#room-${room} .battle`).boundingBox()
  const frame = await s.locator('#irv-room').boundingBox()
  if (scene === null || frame === null) return Number.NaN
  const box = ({ x, y, width, height }: typeof scene) => ({ left: x, top: y, width, height })
  return outsideOf(box(scene), box(frame))
}

/** The frame lies over no button, no line of the chat and no field of Showdown's, and nothing of
 * Showdown's scene shows round it. */
export async function coversNothing(player: RoomPlayer, message: string): Promise<void> {
  await expect.poll(() => sceneOut(player), { message }).toBe(0)
  await expect.poll(() => under(player, 'button'), { message }).toEqual([])
  await expect.poll(() => under(player, CHAT_PARTS), { message }).toEqual([])
}

/** The size of the picture in our page. */
export async function picture(
  { game }: Pick<RoomPlayer, 'game'>,
  at = '#screen',
): Promise<number[]> {
  const box = await game.locator(at).boundingBox()
  return box === null ? [] : [Math.round(box.width), Math.round(box.height)]
}

export const sizeButton = ({ game }: Pick<RoomPlayer, 'game'>) => game.locator('#room-size')

/** Black 2 runs in the room after the lead, with the larger frame. */
export async function started(player: RoomPlayer): Promise<void> {
  await button(player).click()
  await pickFile(player.inFrame)
  await player.pickLead()
  await expect(player.game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await expect(sizeButton(player)).toHaveText('Smaller', { timeout: 60_000 })
}

export async function done(stack: RoomStack, player: RoomPlayer): Promise<void> {
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(player.tabs.aborted).toEqual([])
  expect(player.tabs.errors).toEqual([])
  await player.tabs.context.close()
}
