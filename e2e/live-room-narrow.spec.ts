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
/** The narrowest frame that gets the button of the size (#268): the scene at Showdown's full width.
 * Under it the add-on says `fixed`, and the button goes. */
const SIZED = 640
const HEIGHT = 359
/** Frames of that height whose strip beside Black 2's top screen is 120 and 140 px wide; the one at
 * `SIZED` leaves 162. */
const BESIDE = [598, 618] as const
/** The lowest frames that the add-on makes larger with the bar beside and a strip of 120 px (#268):
 * those of Black 2's top screen and of Emerald at a ratio of 1. */
const GROWN = { black2: [808, 517], emerald: [765, 431] } as const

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

/** Where the page puts the bar: over the picture, or at its right side (#257). */
type BarPlace = 'above' | 'beside'

/** The picture's element, the line to look at and the place that the bar has to stand in. */
interface Wanted {
  readonly picture: string
  readonly line?: string
  readonly place: BarPlace
  /** The picture is a whole multiple of the game's, so beside the bar it can be lower than the
   * page. */
  readonly multiple?: boolean
}

/** The parts of the DOM that `faultWith` reads; the e2e compiles without its types. */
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

/** What is wrong with the bar while `line` stands in it, or nothing: the bar in another place, the
 * line cut, a button that does not stand whole in the bar, a picture under the bar, or one beside it
 * that lacks the page's height. One call, which puts the line back, so no look of the page comes
 * between. */
const faultWith = ({ game }: Pick<RoomPage, 'game'>, wanted: Wanted) =>
  game.locator('#room-bar').evaluate((element, { picture, line: text, place, multiple }) => {
    const { document, innerWidth, innerHeight } = globalThis as unknown as {
      document: {
        querySelector(selector: string): Box
        documentElement: { classList: { contains(name: string): boolean } }
      }
      innerWidth: number
      innerHeight: number
    }
    /** What is wrong with the place of the bar, whose box is `edge`, or with the picture beside it. */
    const placeFaults = (edge: Rect): string[] => {
      const wrong: string[] = []
      const stands = document.documentElement.classList.contains('bar-beside') ? 'beside' : 'above'
      if (stands !== place) wrong.push(`the bar stands ${stands} the picture`)
      const shown = document.querySelector(picture).getBoundingClientRect()
      const free = place === 'above' ? shown.top - edge.bottom : edge.left - shown.right
      if (free < -0.5) wrong.push('the bar covers the picture')
      if (
        place === 'beside' &&
        multiple !== true &&
        shown.bottom - shown.top < 0.99 * innerHeight
      ) {
        wrong.push('the picture is lower than the page')
      }
      return wrong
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
    faults.push(...placeFaults(edge))
    link.textContent = before
    return faults.join(', ')
  }, wanted)

/** Gives the frame the size of one that is `width` x `tall` px with the add-on's border. */
const frameOf = (page: Page, width: number, tall: number) =>
  page.locator('iframe').evaluate(
    (frame, size) => {
      const { style } = frame as unknown as { style: { width: string; height: string } }
      style.width = `${String(size[0])}px`
      style.height = `${String(size[1])}px`
    },
    [width - 4, tall - 4] as const,
  )

interface Whole {
  readonly picture: string
  readonly lines: readonly string[]
  readonly width: number
  /** The frame's height; `HEIGHT` unless the frame stands larger. */
  readonly tall?: number
  readonly place?: BarPlace
  readonly multiple?: boolean
}

/** The bar stands at its `place`, above the picture at the height of `width`'s page, and each of
 * `lines` stands whole in it, without and with the list's button. */
async function expectWhole(
  room: RoomPage,
  { picture, lines, width, tall = HEIGHT, place = 'above', multiple = false }: Whole,
): Promise<void> {
  await frameOf(room.page, width, tall)
  const height = place === 'above' ? barFor(width - 4) : tall - 4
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
      expect(await faultWith(room, { picture, line, place, multiple }), message).toBe('')
    }
  }
}

/** `expectWhole` for each frame that the add-on makes: the widest with the button of the size, the
 * others without it. */
async function expectFrames(
  room: RoomPage,
  { place, ...game }: Omit<Whole, 'width' | 'place'> & { readonly place: BarPlace },
): Promise<void> {
  await say(room.page, 'grows')
  await expect(room.game.locator('#room-size')).toBeVisible()
  await expectWhole(room, { ...game, width: SIZED, place })
  await say(room.page, 'fixed')
  await expect(room.game.locator('#room-size')).toBeHidden()
  for (const width of FRAMES) await expectWhole(room, { ...game, width })
}

/** `expectWhole` in a larger frame, where "Smaller" stands in the strip beside the picture. */
async function expectGrown(
  room: RoomPage,
  [width, tall]: readonly [number, number],
  game: Pick<Whole, 'picture' | 'lines' | 'multiple'>,
): Promise<void> {
  await say(room.page, 'grown')
  await expect(room.game.locator('#room-size')).toHaveText('Smaller')
  await expectWhole(room, { ...game, width, tall, place: 'beside' })
  const bar = await room.game.locator('#room-bar').boundingBox()
  expect(Math.floor(bar?.width ?? 0)).toBe(120)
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
      const place = view === 'both screens' ? 'above' : 'beside'
      const game = { picture: '#game canvas', lines: BLACK2_LINES }
      await expectFrames(room, { ...game, place })
      // The button of the sceneries stands among those that every width holds whole (#273).
      await expect(room.game.locator('#room-scenery')).toBeVisible()
      if (view === 'the top screen') {
        for (const width of BESIDE) await expectWhole(room, { ...game, width, place: 'beside' })
        await expectGrown(room, GROWN.black2, game)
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
    const game = { picture: '#screen', lines, multiple: true }
    await expectFrames(room, { ...game, place: 'beside' })
    await expectGrown(room, GROWN.emerald, game)
    expect(room.faults).toEqual([])
  })
})

/** The windows in which the frame over Showdown's scene is narrow, or was. The old client keeps its
 * scene at full width in one of 640 px, so the top screen leaves the bar its strip beside it. */
const WINDOWS = [
  { client: 'new', width: 640, frame: 360, place: 'above' },
  { client: 'new', width: 580, frame: 300, place: 'above' },
  { client: 'old', width: 640, frame: 640, place: 'beside' },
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

  for (const { client, width, frame, place } of WINDOWS) {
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
        .poll(() => faultWith(player, { picture: '#game canvas', place }), { timeout: 30_000 })
        .toBe('')
      if (place === 'above') {
        const bar = await game.locator('#room-bar').boundingBox()
        expect(bar?.height).toBe(barFor(frame - 4))
      }
      await forfeit(player)
      expect(tabs.errors).toEqual([])
      await tabs.context.close()
    })
  }
})
