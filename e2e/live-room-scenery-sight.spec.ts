// What of the sceneries' panel and of the game beside it stays in sight (#273), in Chromium and in
// Firefox, with the drawn game of live-room-page.ts: the chosen tile, the words of the walk's cover
// left of the panel, and the focus once the panel closes.
import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { openRoom, type RoomPage, startGame, startShowdownPage } from './live-room-page.ts'
import { say } from './live-room-parent.ts'
import {
  chosenInSight,
  FIRST_LOOKS,
  keep,
  list,
  opener,
  ours,
  putAtFoot,
  radio,
  sceneries,
  scrolled,
  standIn,
  tell,
} from './live-room-scenery-page.ts'

let gen5: ViteDevServer
let showdown: Awaited<ReturnType<typeof startShowdownPage>>

test.describe.configure({ timeout: 120_000 })

test.beforeAll(async () => {
  gen5 = await startGen5Server()
  showdown = await startShowdownPage()
})

test.afterAll(async () => {
  showdown.close()
  await gen5.close()
})

async function playing(page: Page): Promise<RoomPage> {
  await standIn(page)
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  return room
}

test('scrolls the chosen tile whole into sight after a choice and at the opening', async ({
  page,
}) => {
  const room = await playing(page)
  await opener(room).click()
  // The tile is flush with the list's foot, so the looks that come for it would cut it.
  await putAtFoot(room, 'Castelia Gym')
  await radio(room, 'Castelia Gym').click()
  await expect(room.game.locator('#room-sceneries').getByLabel('Look')).toBeVisible()
  await expect.poll(() => chosenInSight(room)).toBe(true)

  await opener(room).click()
  await expect(sceneries(room)).toBeHidden()
  await opener(room).click()
  await expect.poll(() => chosenInSight(room)).toBe(true)
  await putAtFoot(room, 'Castelia Gym', 30)
  await opener(room).click()
  await opener(room).click()
  await expect.poll(() => chosenInSight(room)).toBe(true)
  expect(room.faults).toEqual([])
})

test('leaves the list where it is when the chosen tile is in sight, or was left', async ({
  page,
}) => {
  const room = await playing(page)
  await opener(room).click()
  await radio(room, 'Competition').click()
  await putAtFoot(room, 'Competition', -12)
  const before = await scrolled(room)
  await keep(room, FIRST_LOOKS)
  await expect.poll(() => scrolled(room)).toBe(before)

  // Browsed away from the chosen tile, a note under the list moves nothing.
  await list(room).evaluate((element) => {
    ;(element as unknown as { scrollTop: number }).scrollTop = 0
  })
  await tell(room, { takes: 'after-turn' })
  await expect(sceneries(room)).toContainText('Changes after this turn.')
  expect(await scrolled(room)).toBe(0)
  await tell(room, { takes: 'now' })
  await expect(sceneries(room)).not.toContainText('Changes after this turn.')

  // A note that would cut the tile in sight moves the list with it.
  await putAtFoot(room, 'Competition')
  await tell(room, { takes: 'after-turn' })
  await expect(sceneries(room)).toContainText('Changes after this turn.')
  await expect.poll(() => chosenInSight(room)).toBe(true)
  expect(room.faults).toEqual([])
})

test('leaves the keys on its button where the game takes none', async ({ page }) => {
  const room = await playing(page)
  // The top screen alone: the game's place is inert.
  await say(page, 'under')
  await opener(room).click()
  await page.keyboard.press('Escape')
  await expect(sceneries(room)).toBeHidden()
  await expect(opener(room)).toBeFocused()
  await opener(room).press('Enter')
  await opener(room).press('Enter')
  await expect(sceneries(room)).toBeHidden()
  await expect(opener(room)).toBeFocused()
  expect(room.faults).toEqual([])
})

/** Puts the walk's cover with its words over the game, as cover-view.ts does. */
const coverUp = (room: RoomPage) =>
  ours(room).evaluate(() => {
    interface Part {
      hidden: boolean
      textContent: string
      append(part: Part): void
    }
    const { document } = globalThis as unknown as {
      document: { querySelector(selector: string): Part }
    }
    const cover = document.querySelector('#cover')
    document.querySelector('#game').append(cover)
    document.querySelector('#cover-words').textContent = 'Taking pictures'
    cover.hidden = false
  })

/** What of the cover's words is not whole in the game left of the panel. */
const cutWords = (room: RoomPage) =>
  ours(room).evaluate(() => {
    interface Part {
      getBoundingClientRect(): { left: number; right: number }
    }
    const { document } = globalThis as unknown as {
      document: { querySelector(selector: string): Part }
    }
    const at = (selector: string) => document.querySelector(selector).getBoundingClientRect()
    const words = at('#cover-words')
    const game = at('#game')
    const panel = at('#room-sceneries')
    const end = Math.min(game.right, panel.left)
    return words.left >= game.left - 0.5 && words.right <= end + 0.5
      ? undefined
      : { words: [words.left, words.right], game: [game.left, end] }
  })

/** The frames' sizes with the add-on's border: the smallest, the one with the bar beside the game,
 * and a larger one. */
const SIZES = [
  [300, 359],
  [598, 360],
  [892, 580],
] as const

test('keeps the words of the walk’s cover left of the open panel', async ({ page }) => {
  const room = await playing(page)
  await say(page, 'under')
  await opener(room).click()
  await coverUp(room)
  for (const [width, height] of SIZES) {
    await page.locator('iframe').evaluate(
      (frame, size) => {
        const { style } = frame as unknown as { style: { width: string; height: string } }
        style.width = `${String(size[0] - 4)}px`
        style.height = `${String(size[1] - 4)}px`
      },
      [width, height] as const,
    )
    await expect.poll(() => cutWords(room), { message: String(width) }).toBeUndefined()
  }
  expect(room.faults).toEqual([])
})
