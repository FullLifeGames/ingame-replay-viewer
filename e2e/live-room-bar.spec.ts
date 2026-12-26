// The bar in Showdown's battle room (#247): its lines beside its buttons, the sound and the list, in
// Chromium and in Firefox, with the frame's page and the drawn game of live-room.spec.ts
// (live-room-page.ts).
import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { SENT_LINE } from '../src/web/gen5/live-words.ts'
import {
  MENU_BACK,
  NEXT_BELOW,
  OWN_BELOW,
  TURN_BELOW,
  WAITS_BELOW,
} from '../src/web/gen5/room-lines.ts'
import { ROOM_BAR } from '../src/web/live/room-port.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import { SAID, STATE_SAID } from '../src/web/practice/live-said.ts'
import {
  fake,
  openRoom,
  type RoomPage,
  rowsOf,
  startGame,
  startShowdownPage,
  writeList,
} from './live-room-page.ts'
import { say, SCENE } from './live-room-parent.ts'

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

const focused = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => {
    const { document } = globalThis as unknown as {
      document: { activeElement: { id: string } | null }
    }
    return document.activeElement?.id
  })

/** The button `id` stands whole in the bar of a frame 636 px wide. */
async function expectInBar({ game }: RoomPage, id: string): Promise<void> {
  const box = await game.locator(`#${id}`).boundingBox()
  if (box === null) throw new Error(`${id} does not show`)
  expect(box.x + box.width, id).toBeLessThanOrEqual(SCENE.left + 636)
  expect(box.y + box.height, id).toBeLessThanOrEqual(SCENE.top + ROOM_BAR)
}

test("holds each of the live lines whole in the bar, the Showdown tab's first", async ({
  page,
}) => {
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  const { game } = room
  const link = game.locator('#link')
  const write = (selector: string, text: string) =>
    game.locator(selector).evaluate((element, line) => {
      ;(element as unknown as { textContent: string }).textContent = line
    }, text)
  // Every button in the bar, at the narrowest frame: Showdown's scene less the frame's border.
  await writeList(
    room,
    Array.from({ length: 123 }, (_, line) => `|c|a|${String(line)}`),
  )
  await expect(game.locator('#room-not-shown')).toBeVisible()
  await page.locator('iframe').evaluate((frame) => {
    ;(frame as unknown as { style: { width: string } }).style.width = '636px'
  })
  // Both screens, with their button and that of where they stand, as the add-on would have it.
  await say(page, 'under')
  await game.getByRole('button', { name: 'Both screens' }).click()
  await say(page, 'over')
  for (const id of [
    'room-view',
    'room-stand',
    'room-back',
    'room-not-shown',
    'room-sound',
    'room-full',
  ]) {
    await expectInBar(room, id)
  }
  await write('#above-game p', SENT_LINE)
  await expect(game.locator('#above-game p')).toBeVisible()
  await expect(game.locator('#status')).toBeHidden()
  const { closed, gone, apart, noAnswer, lost, lapsed, noBattle, refusals } = SAID
  const lines = [closed, gone, apart, noAnswer, lost, lapsed, noBattle]
  for (const line of [...lines, ...Object.values(refusals), ...Object.values(STATE_SAID)]) {
    await write('#link', roomWords(line))
    await expect(link).toBeVisible()
    await expect(game.locator('#above-game p')).toBeHidden()
    const seen = await rowsOf(room, '#link')
    expect(seen.rows, line).toBeGreaterThan(0)
    expect(seen.rows, line).toBeLessThanOrEqual(3)
    expect(seen.above, line).toBeLessThanOrEqual(0)
    expect(seen.below, line).toBeLessThanOrEqual(0)
    expect(seen.inBar, line).toBe(true)
  }
})

/** How many pixels of the bar's lines are cut with `line` alone in `selector`. One call, so no look
 * of the page comes between. */
const cutWith = ({ game }: RoomPage, selector: string, line: string) =>
  game.locator('#room-lines').evaluate(
    (element, [at, text]) => {
      interface Lines {
        readonly scrollHeight: number
        readonly clientHeight: number
        querySelector(selector: string): { textContent: string }
      }
      const lines = element as unknown as Lines
      for (const each of ['#link', '#above-game p', '#room-where']) {
        lines.querySelector(each).textContent = ''
      }
      lines.querySelector(at).textContent = text
      return lines.scrollHeight - lines.clientHeight
    },
    [selector, line] as const,
  )

/** Where `selector` ends in the frame; far below where it does not show. */
const footOf = async ({ game }: RoomPage, selector: string) => {
  const box = await game.locator(selector).boundingBox()
  return box === null ? Number.POSITIVE_INFINITY : box.y + box.height
}

/** Gives our page the room of a frame over a scene of `width` by `height`, less its border. */
const overScene = (page: Page, width: number, height: number) =>
  page.locator('iframe').evaluate(
    (frame, size) => {
      const { style } = frame as unknown as { style: { width: string; height: string } }
      style.width = `${String(size[0])}px`
      style.height = `${String(size[1])}px`
    },
    [width - 4, height - 4] as const,
  )

/** The old client's scene with the strip under it, and the narrowest one of the new client that
 * still has the bar beside the picture: at 472 px of width the strip beside it is under 120. */
const BESIDE = [
  [640, 367],
  [480, 270],
] as const

const barBeside = ({ game }: RoomPage) =>
  game.locator('html').evaluate((root) => {
    const { classList } = root as unknown as { classList: { contains(name: string): boolean } }
    return classList.contains('bar-beside')
  })

test('cuts none of the lines of the top screen, nor the one of a menu on its way back', async ({
  page,
}) => {
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  const { game } = room
  await writeList(room, ['|c|a|hi', '|c|b|ho'])
  await say(page, 'under')
  for (const [width, height] of BESIDE) {
    await overScene(page, width, height)
    await expect.poll(() => barBeside(room), { message: String(width) }).toBe(true)
    const below = [WAITS_BELOW, TURN_BELOW, NEXT_BELOW, OWN_BELOW]
    for (const line of below) {
      const at = line === OWN_BELOW ? '#above-game p' : '#room-where'
      expect(await cutWith(room, at, line), `${String(width)}: ${line}`).toBeLessThanOrEqual(0)
    }
    expect(await footOf(room, '#room-full'), String(width)).toBeLessThanOrEqual(
      await footOf(room, '#stage'),
    )
  }
  await overScene(page, 472, 266)
  await expect.poll(() => barBeside(room)).toBe(false)
  await game.getByRole('button', { name: 'Both screens' }).click()
  await say(page, 'over')
  await expect(game.locator('#room-stand')).toBeVisible()
  for (const [width, height] of BESIDE) {
    await overScene(page, width, height)
    expect(await cutWith(room, '#room-where', MENU_BACK), String(width)).toBeLessThanOrEqual(0)
  }
  expect(room.faults).toEqual([])
})

test("turns the game's sound off and on, and keeps the choice over a visit elsewhere", async ({
  page,
}) => {
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  const { game } = room
  const gain = async () => (await fake(room)).gain
  await game.getByRole('button', { name: 'Turn the sound off' }).click()
  await expect.poll(gain).toBe(0)
  await expect.poll(() => focused(room)).toBe('game')
  await say(page, 'hidden')
  await say(page, 'shown')
  // Over the page's looks at the game.
  await page.waitForTimeout(1200)
  expect(await gain()).toBe(0)
  await game.getByRole('button', { name: 'Turn the sound on' }).click()
  await expect.poll(gain).toBe(0.5)
  expect(room.faults).toEqual([])
})

test('opens the list over the game, and closes it at its button and at Escape', async ({
  page,
}) => {
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  const { game } = room
  const button = game.locator('#room-not-shown')
  const list = game.locator('#beside')
  await expect(button).toBeHidden()
  await writeList(room, ['|c|a|hi', '|c|b|ho'])
  await expect(button).toBeVisible()
  await expect(button).toHaveText((await game.locator('#not-shown').textContent()) ?? '?')
  await expect(list).toBeHidden()

  await button.click()
  await expect(list).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect.poll(() => focused(room)).toBe('beside')
  const over = await list.boundingBox()
  const stage = await game.locator('#stage').boundingBox()
  expect(over).toEqual(stage)
  // The game runs on beneath it.
  const frames = async () =>
    game.locator('html').evaluate(() => (globalThis as unknown as { fake: { frame: number } }).fake)
  const before = (await frames()).frame
  await expect.poll(async () => (await frames()).frame).toBeGreaterThan(before)
  await button.click()
  await expect(list).toBeHidden()
  await expect.poll(() => focused(room)).toBe('game')

  await button.click()
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(() => focused(room)).toBe('game')
  expect(room.faults).toEqual([])
})
