// The bar in a narrow window (#270), in Chromium and in Firefox: in frames down to 300 px every
// sentence of the bar stands whole, every button stands whole in the bar, and the bar covers no
// picture. The page around the frame is a stand-in (live-room-parent.ts) with a drawn game for
// Black 2 and no game yet for Emerald; the last tests take Showdown's own client in a narrow window.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import * as black2 from '../src/web/gen5/live-words.ts'
import * as below from '../src/web/gen5/room-lines.ts'
import { barFor } from '../src/web/live/room-narrow.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import * as shared from '../src/web/practice/live-said.ts'
import { FRAME_ORIGIN, openEmerald, startEmeraldParent } from './live-room-emerald-page.ts'
import { openRoom, pickFile, startGame, startShowdownPage } from './live-room-page.ts'
import { type RoomPage, say } from './live-room-parent.ts'
import { seen } from './live-room-seen.ts'
import { atPreview, button, forfeit } from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'

test.describe.configure({ timeout: 300_000 })

/** The frames' sizes, border of 2 px on each side included, as the add-on makes them: the page is
 * 4 px less each way. They stand on both sides of the widths at which the bar takes another row. */
const FRAMES = [564, 563, 516, 476, 360, 356, 355, 300] as const
const HEIGHT = 359

/** Every text among a module's exports, and in the records among them. */
const texts = (from: object): string[] =>
  Object.values(from).flatMap((value: unknown) => {
    if (typeof value === 'string') return [value]
    return typeof value === 'object' && value !== null ? texts(value) : []
  })

/** A stop's line stands under its note in the game's place, which says it whole. */
const BLACK2_LINES = [
  ...new Set(
    [...texts(shared), ...texts(black2), ...texts(below)]
      .filter((line) => line !== black2.UNREAD_LINE)
      .map(roomWords),
  ),
]

/** Every sentence of Emerald's bar, in the room's words. Its words bring the species data, which
 * the runner cannot load, so the frame's page reads them from the dev server. */
const EMERALD_LINES = `(async () => {
  const shared = await import('/practice/live-said.ts')
  const emerald = await import('/live/emerald-words.ts')
  const { emeraldRoomWords } = await import('/live/emerald-room-words.ts')
  const texts = (from) => Object.values(from).flatMap((value) => {
    if (typeof value === 'string') return [value]
    return typeof value === 'object' && value !== null ? texts(value) : []
  })
  const name = 'Wigglytuff-X'
  const built = [
    ...[true, false].map((forced) => emerald.askLine(name, { first: 'Basculegion-', forced })),
    emerald.moreMovesLine(name, 4, 5),
    emerald.rechargeLine(name),
  ]
  return [...new Set([...texts(shared), ...texts(emerald), ...built].map(emeraldRoomWords))]
})()`

/** What is wrong with the bar while `line` stands in it, or nothing: the line cut, a button that
 * does not stand whole in the bar, or a picture under the bar. One call, which puts the line back,
 * so no look of the page comes between. */
const faultWith = ({ game }: Pick<RoomPage, 'game'>, picture: string, line: string | undefined) =>
  game.locator('#room-bar').evaluate(
    (element, [at, text]) => {
      interface Rect {
        readonly left: number
        readonly right: number
        readonly top: number
        readonly bottom: number
      }
      interface Box {
        textContent: string
        readonly id: string
        readonly scrollWidth: number
        readonly clientWidth: number
        readonly scrollHeight: number
        readonly clientHeight: number
        querySelector(selector: string): Box
        querySelectorAll(selector: string): Iterable<Box>
        getClientRects(): { length: number }
        getBoundingClientRect(): Rect
      }
      const { document, innerWidth } = globalThis as unknown as {
        document: { querySelector(selector: string): Box }
        innerWidth: number
      }
      const bar = element as unknown as Box
      const lines = bar.querySelector('#room-lines')
      const link = lines.querySelector('#link')
      const before = link.textContent
      if (text !== undefined) link.textContent = text
      const edge = bar.getBoundingClientRect()
      const right = Math.min(edge.right, innerWidth) + 0.5
      const outside = (box: Rect) =>
        [box.left < edge.left, box.right > right, box.top < edge.top].includes(true) ||
        box.bottom > edge.bottom + 0.5
      const faults: string[] = []
      if (lines.scrollHeight > lines.clientHeight) faults.push('the lines are cut at the foot')
      if (lines.scrollWidth > lines.clientWidth) faults.push('the lines are cut at the side')
      for (const each of bar.querySelectorAll('button, a')) {
        if (each.getClientRects().length === 0) continue
        if (outside(each.getBoundingClientRect())) {
          faults.push(`${each.id || 'the link'} stands outside the bar`)
        }
        if (each.scrollWidth > each.clientWidth + 1) faults.push(`${each.id} is cut`)
      }
      const shown = document.querySelector(at).getBoundingClientRect()
      if (shown.top < edge.bottom - 0.5) faults.push('the bar stands over the picture')
      link.textContent = before
      return faults.join(', ')
    },
    [picture, line] as const,
  )

/** Gives the frame the size of one that is `width` px wide with the add-on's border. */
const frameOf = (page: Page, width: number) =>
  page.locator('iframe').evaluate(
    (frame, size) => {
      const { style } = frame as unknown as { style: { width: string; height: string } }
      style.width = `${String(size[0])}px`
      style.height = `${String(size[1])}px`
    },
    [width - 4, HEIGHT - 4] as const,
  )

/** The bar stands at the height of `width`'s page, and each of `lines` stands whole in it, without
 * and with the list's button. */
async function expectWhole(
  room: RoomPage,
  { picture, lines, width }: { picture: string; lines: readonly string[]; width: number },
): Promise<void> {
  await frameOf(room.page, width)
  const height = barFor(width - 4)
  await expect
    .poll(async () => (await room.game.locator('#room-bar').boundingBox())?.height, {
      message: `the bar at ${String(width)}`,
    })
    .toBe(height)
  for (const list of [false, true]) {
    await room.game.locator('#room-not-shown').evaluate((element, on) => {
      const button = element as unknown as { hidden: boolean; textContent: string }
      button.hidden = !on
      button.textContent = 'Not shown in the game (123)'
    }, list)
    for (const line of lines) {
      const message = `${String(width)}${list ? ' with the list' : ''}: ${line}`
      expect(await faultWith(room, picture, line), message).toBe('')
    }
  }
}

test.describe('Black 2 on the stand-in', () => {
  let gen5: ViteDevServer
  let showdown: Awaited<ReturnType<typeof startShowdownPage>>

  test.beforeAll(async () => {
    gen5 = await startGen5Server()
    showdown = await startShowdownPage()
  })

  test.afterAll(async () => {
    showdown.close()
    await gen5.close()
  })

  for (const view of ['the top screen', 'both screens'] as const) {
    test(`holds every sentence and button with ${view} in a narrow frame`, async ({ page }) => {
      const room = await openRoom(page, showdown.origin)
      await startGame(room)
      await say(page, 'under')
      if (view === 'both screens') {
        await room.game.getByRole('button', { name: 'Both screens' }).click()
        await say(page, 'over')
        await expect(room.game.locator('#room-stand')).toBeVisible()
      }
      for (const width of FRAMES) {
        await expectWhole(room, { picture: '#game canvas', lines: BLACK2_LINES, width })
      }
      expect(room.faults).toEqual([])
    })
  }
})

test.describe('Emerald on the stand-in', () => {
  let showdown: Awaited<ReturnType<typeof startEmeraldParent>>

  test.beforeAll(async () => {
    showdown = await startEmeraldParent()
  })

  test.afterAll(() => {
    showdown.close()
  })

  test('holds every sentence and button in a narrow frame', async ({ page }) => {
    const room = await openEmerald(page, showdown.origin)
    const frame = page.frames().find((each) => each.url().startsWith(FRAME_ORIGIN))
    if (frame === undefined) throw new Error('no frame holds our page')
    const lines = await frame.evaluate<string[]>(EMERALD_LINES)
    expect(lines.length).toBeGreaterThan(30)
    for (const width of FRAMES) {
      await expectWhole(room, { picture: '#screen', lines, width })
    }
    expect(room.faults).toEqual([])
  })
})

/** The windows in which the frame over Showdown's scene is narrow, or was. */
const WINDOWS = [
  { client: 'new', width: 640, frame: 360 },
  { client: 'new', width: 580, frame: 300 },
  { client: 'old', width: 640, frame: 640 },
] as const

test.describe('in Showdown’s own client', () => {
  test.skip(
    !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
    'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
  )

  let stack: RoomStack

  test.beforeAll(async () => {
    test.setTimeout(300_000)
    stack = await startRoomStack()
  })

  test.afterAll(async () => {
    await stopRoomStack(stack)
  })

  for (const { client, width, frame } of WINDOWS) {
    test(`holds the bar whole in a window of ${String(width)} px, in the ${client} client`, async ({
      browser,
    }) => {
      const player = await atPreview(browser, stack, client)
      const { s, game, tabs } = player
      await button(player).click()
      await pickFile(player.inFrame)
      await player.pickLead()
      await expect(game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
      await s.setViewportSize({ width, height: 729 })
      await expect
        .poll(async () => Math.round((await seen(player)).frame?.width ?? 0), { timeout: 60_000 })
        .toBe(frame)
      await expect
        .poll(() => faultWith(player, '#game canvas', undefined), { timeout: 30_000 })
        .toBe('')
      const bar = await game.locator('#room-bar').boundingBox()
      expect(bar?.height).toBe(barFor(frame - 4))
      await forfeit(player)
      expect(tabs.errors).toEqual([])
      await tabs.context.close()
    })
  }
})
