// The button and the panel of the sceneries in Showdown's battle room (#273), in Chromium and in
// Firefox, with the drawn game of live-room-page.ts. A stand-in takes the picture walk's place, and
// the pictures are plain colours of ours (live-room-scenery-page.ts). With LIVE_ROOM_FRAMES set to
// a folder, the tests write pictures of the panel.
import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { openEmerald, startEmeraldParent } from './live-room-emerald-page.ts'
import { shoot } from './live-room-large-page.ts'
import { fake, openRoom, type RoomPage, startGame, startShowdownPage } from './live-room-page.ts'
import { say } from './live-room-parent.ts'
import {
  FIRST_LOOKS,
  hasKeys,
  hiddenParts,
  keep,
  list,
  look,
  opener,
  ours,
  presses,
  radio,
  sceneries,
  shown,
  spoken,
  standIn,
  tell,
  topLine,
  walkButton,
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

/** The battle room with the game started and the stand-in for the walk in place. */
async function playing(page: Page): Promise<RoomPage> {
  await standIn(page)
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  return room
}

const choice = (room: RoomPage) =>
  ours(room).evaluate<string | undefined>('window.gen5.live.scenery.choice()')

const OFFER =
  'Your game can take small pictures of the places. It stands still for 10 to 20 seconds.'

test('opens at its button, closes at Escape, and gives the game its keys back', async ({
  page,
}) => {
  const room = await playing(page)
  await expect(sceneries(room)).toBeHidden()
  await opener(room).click()
  await expect(sceneries(room)).toBeVisible()
  await expect(opener(room)).toHaveAttribute('aria-expanded', 'true')
  await hasKeys(room, 'As the battle gives it')
  await page.keyboard.press('x')
  expect((await fake(room)).inputs).toEqual([])
  await page.keyboard.press('Escape')
  await expect(sceneries(room)).toBeHidden()
  await page.keyboard.press('x')
  expect((await fake(room)).inputs).toEqual(['x'])

  await opener(room).click()
  await opener(room).click()
  await expect(sceneries(room)).toBeHidden()
  expect(room.faults).toEqual([])
})

test('chooses each place the arrows step to, and its look in the foot', async ({ page }) => {
  const room = await playing(page)
  await opener(room).click()
  await page.keyboard.press('ArrowDown')
  await expect(radio(room, "Shauntal's room")).toBeChecked()
  await hasKeys(room, "Shauntal's room")
  await expect.poll(() => choice(room)).toBe('pokemon_league_5')
  await expect(look(room)).toBeHidden()

  await radio(room, 'Route 19').click()
  await expect.poll(() => choice(room)).toBe('route_19')
  await expect(look(room)).toHaveValue('route_19')
  await look(room).selectOption({ label: 'Autumn, on water' })
  await expect.poll(() => choice(room)).toContain('autumn')
  await expect(radio(room, 'Route 19')).toBeChecked()

  await radio(room, 'As the battle gives it').click()
  await expect.poll(() => choice(room)).toBeUndefined()
  await expect(look(room)).toBeHidden()
  expect(room.faults).toEqual([])
})

test('fills an empty tile as its picture comes, with the focus and the scroll where they were', async ({
  page,
}) => {
  const room = await playing(page)
  await opener(room).click()
  await expect(sceneries(room).getByRole('group', { name: 'Film sets' })).toBeVisible()
  await radio(room, 'Living room').click()
  await expect.poll(() => choice(room)).toBe('studio_11_1')
  expect((await shown(room, 'Living room')).image).toBe('none')
  const scrolled = () =>
    list(room).evaluate((element) => (element as unknown as { scrollTop: number }).scrollTop)
  const before = await scrolled()
  expect(before).toBeGreaterThan(0)

  await keep(room, ['studio_11_1'], 'side')
  await expect.poll(async () => (await shown(room, 'Living room')).image).toContain('blob:')
  expect((await shown(room, 'Living room')).size).toBe('200% auto')
  await hasKeys(room, 'Living room')
  expect(await scrolled()).toBe(before)

  await keep(room, ['studio_11_1', 'route_19'])
  await expect.poll(async () => (await shown(room, 'Route 19')).size).toBe('100% auto')
  await expect.poll(async () => (await shown(room, 'Living room')).size).toBe('100% auto')
  expect(room.faults).toEqual([])
})

test('walks at a press, and offers the walk while a place has no picture', async ({ page }) => {
  const room = await playing(page)
  await opener(room).click()
  await expect(topLine(room)).toHaveText('Your game takes the pictures during a battle.')
  await expect(walkButton(room)).toBeDisabled()
  await tell(room, { takes: 'now' })
  await expect(topLine(room)).toHaveText(OFFER)
  await shoot(page, 'scenery-empty')
  await walkButton(room).click()
  expect(await presses(room)).toEqual({ starts: 1, stops: 0 })

  await tell(room, { walk: 'on' })
  await keep(room, FIRST_LOOKS.slice(0, 13))
  await expect(topLine(room)).toHaveText('Taking pictures: 13 of 32')
  await expect(walkButton(room)).toHaveText('Stop')
  // A screen reader hears the count at the walk's start, and not at each picture.
  const said = await spoken(room).textContent()
  await keep(room, FIRST_LOOKS.slice(13, 20))
  await expect(topLine(room)).toHaveText('Taking pictures: 20 of 32')
  await expect(spoken(room)).toHaveText(said ?? '')
  await shoot(page, 'scenery-walk')
  await walkButton(room).click()
  expect(await presses(room)).toEqual({ starts: 1, stops: 1 })

  await tell(room, { walk: 'off' })
  await expect(topLine(room)).toHaveText('12 places have no picture yet.')
  await expect(spoken(room)).toHaveText('12 places have no picture yet.')
  await keep(room, FIRST_LOOKS.slice(20, 31))
  await tell(room, { walk: 'on' })
  await expect(topLine(room)).toHaveText('Taking pictures: 31 of 32')
  await walkButton(room).focus()
  await keep(room, FIRST_LOOKS.slice(31))
  await expect(walkButton(room)).toBeHidden()
  await expect(spoken(room)).toHaveText('Taking pictures: 32 of 32')
  await hasKeys(room, 'As the battle gives it')
  await tell(room, { walk: 'off' })
  await shoot(page, 'scenery-full')

  await page.keyboard.press('Escape')
  await room.game.getByRole('button', { name: 'Black 2', exact: true }).click()
  await room.game.getByRole('button', { name: 'Forget the game file' }).click()
  await opener(room).click()
  await expect(room.game.locator('#room-kept')).toBeHidden()
  await expect(topLine(room)).toHaveText(OFFER)
  await expect.poll(async () => (await shown(room, 'Route 19')).image).toBe('none')
  expect(room.faults).toEqual([])
})

/** The frames' sizes with the add-on's border: the smallest, and a larger one. */
const SMALLEST = [300, 359] as const
const LARGER = [892, 580] as const
/** The drawing's middle size: the game 474 px wide with the bar beside it. */
const MIDDLE = [598, 360] as const

const frameOf = (page: Page, [width, height]: readonly [number, number]) =>
  page.locator('iframe').evaluate(
    (frame, size) => {
      const { style } = frame as unknown as { style: { width: string; height: string } }
      style.width = `${String(size[0] - 4)}px`
      style.height = `${String(size[1] - 4)}px`
    },
    [width, height] as const,
  )

test('keeps its top, its foot and a tile in sight at every size', async ({ page }) => {
  const room = await playing(page)
  await say(page, 'under')
  await opener(room).click()
  // The most that the top and the foot hold at once: no picture yet, and a note under the look.
  await tell(room, { takes: 'after-turn' })
  await radio(room, 'Route 19').click()
  await expect(sceneries(room)).toContainText('Changes after this turn.')
  for (const [name, size] of Object.entries({ smallest: SMALLEST, middle: MIDDLE })) {
    await frameOf(page, size)
    await expect.poll(() => hiddenParts(room), { message: name }).toEqual([])
    await shoot(page, `scenery-${name}`)
  }
  await say(page, 'grown')
  await frameOf(page, LARGER)
  await expect.poll(() => hiddenParts(room), { message: 'larger' }).toEqual([])
  await keep(room, FIRST_LOOKS.slice(0, 13))
  await shoot(page, 'scenery-larger')

  await page.keyboard.press('Escape')
  await room.game.getByRole('button', { name: 'Full screen' }).click()
  await opener(room).click()
  await expect.poll(() => hiddenParts(room), { message: 'full screen' }).toEqual([])
  await shoot(page, 'scenery-full-screen')
  expect(room.faults).toEqual([])
})

test.describe('Emerald', () => {
  let emerald: Awaited<ReturnType<typeof startEmeraldParent>>

  test.beforeAll(async () => {
    emerald = await startEmeraldParent()
  })

  test.afterAll(() => {
    emerald.close()
  })

  test('has no button of the sceneries in its bar', async ({ page }) => {
    const room = await openEmerald(page, emerald.origin)
    await expect(room.game.locator('#room-sound')).toBeVisible()
    await expect(room.game.locator('#room-scenery')).toHaveCount(0)
    expect(room.faults).toEqual([])
  })
})
