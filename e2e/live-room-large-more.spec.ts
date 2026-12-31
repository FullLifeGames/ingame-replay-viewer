// The larger battle in Showdown's battle room (#268) at the scenes beside the first menu of
// live-room-large.spec.ts, with the drawn picture for Black 2: a double's second request, a monitor
// at 125 %, a turn that plays and the battle's end, the ways out of the room, and a reload.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { coversNothing, done, picture, shoot, sizeButton, started } from './live-room-large-page.ts'
import { atEmerald, missingForStack } from './live-room-emerald-client.ts'
import { buttonsWatched, goBack, goHome, seen, watchButtons } from './live-room-seen.ts'
import {
  atPreview,
  button,
  type Client,
  forfeit,
  playTo,
  type RoomPlayer,
  topOnScene,
} from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { SHOWDOWN_BUTTONS } from './live-room-windows.ts'

const STEP = { timeout: 60_000 }

test.skip(
  !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)

test.describe.configure({ timeout: 180_000 })

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(300_000)
  stack = await startRoomStack({ emerald: missingForStack() === undefined })
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

const rule = async (player: RoomPlayer) => (await seen(player)).larger

/** "Back" among the buttons, which a double's second request has in both clients. */
const BACK = 'button[name="clearChoice"], button[data-cmd="/cancelone"]'

/** Picks the first move on Showdown's buttons, and its target where the client asks for one. */
async function pickMove({ s, room, client }: RoomPlayer): Promise<void> {
  const { moves, targets } = SHOWDOWN_BUTTONS[client]
  await s.locator(`#room-${room} ${moves}`).first().click(STEP)
  const target = s.locator(`#room-${room} ${targets}`).first()
  const back = s.locator(`#room-${room} .battle-controls`).locator(BACK).first()
  await expect(target.or(back).first()).toBeVisible()
  if (await target.isVisible()) await target.click()
}

/** How far the lowest of Showdown's buttons reaches under the window's foot, in px. */
const underTheWindow = ({ s, room }: RoomPlayer) =>
  s.evaluate((id) => {
    const { document, innerHeight } = globalThis as unknown as {
      document: {
        querySelectorAll(selector: string): Iterable<{
          getBoundingClientRect(): { readonly bottom: number; readonly height: number }
        }>
      }
      innerHeight: number
    }
    const shown = [...document.querySelectorAll(`#room-${id} .battle-controls button`)]
      .map((each) => each.getBoundingClientRect())
      .filter((box) => box.height > 0)
    return Math.ceil(Math.max(...shown.map((box) => box.bottom)) - innerHeight)
  }, room)

/** Picks the first Pokémon's move in the battle's first request: the second Pokémon's buttons must
 * fit under the larger frame. */
async function secondRequest(player: RoomPlayer, shot: string): Promise<void> {
  await player.s.setViewportSize({ width: 1600, height: 780 })
  await topOnScene(player, 'the first request')
  await pickMove(player)
  const back = player.s.locator(`#room-${player.room} .battle-controls`).locator(BACK).first()
  await expect(back).toBeVisible()
  await shoot(player.s, shot)
  await expect.poll(() => underTheWindow(player)).toBeLessThanOrEqual(0)
  expect(await rule(player)).toBeDefined()
  await expect(sizeButton(player)).toHaveText('Smaller')
  await coversNothing(player, 'the second request')
  await forfeit(player)
  await done(stack, player)
}

// Scene (review 3, F1): the second Pokémon's request has a line more than the first. Its buttons
// have to fit under the larger frame, else the player scrolls and the frame shrinks.
for (const client of ['old', 'new'] as const satisfies readonly Client[]) {
  test(`keeps a double's second request under the frame in the ${client} client`, async ({
    browser,
  }) => {
    // The team holds a Zoroark, and Showdown asks a team with Illusion for the order of all six.
    const doubles = { format: 'gen5doublesou', places: [0, 1, 2, 3, 4, 5] }
    const player = await atPreview(browser, stack, client, doubles)
    await started(player)
    await secondRequest(player, `${client}-double-second`)
  })
}

// Emerald's request is the highest of all (Gen 9, with Terastallization). Its page stays at the
// prompt for the game file, so Showdown's buttons pick.
test("keeps a double's second request under Emerald's larger frame in the new client", async ({
  browser,
}) => {
  test.skip(missingForStack() !== undefined, missingForStack() ?? '')
  const doubles = { client: 'new', format: 'gen9doublesou', places: [0, 1] } as const
  const player = await atEmerald(browser, stack, doubles)
  await button(player).click()
  await expect(player.game.locator('#room-pick')).toBeVisible(STEP)
  await player.pickLead()
  await expect(sizeButton(player)).toHaveText('Smaller', STEP)
  await secondRequest(player, 'new-double-second-emerald')
})

test.describe('on a monitor at 125 %', () => {
  test.use({ deviceScaleFactor: 1.25 })

  test('shows Black 2 larger and covers nothing', async ({ browser }) => {
    const player = await atPreview(browser, stack, 'new')
    expect(await player.s.evaluate('devicePixelRatio')).toBe(1.25)
    await started(player)
    for (const [width, height] of [
      [1600, 900],
      [1536, 729],
    ] as const) {
      const message = `${String(width)} x ${String(height)} at 125 %`
      await player.s.setViewportSize({ width, height })
      await topOnScene(player, message)
      // Today's picture is under 400 px high.
      await expect.poll(async () => (await picture(player))[1], { message }).toBeGreaterThan(400)
      expect(await rule(player), message).toBeDefined()
      await coversNothing(player, message)
      await shoot(player.s, `ratio125-${String(width)}`)
    }
    await forfeit(player)
    await done(stack, player)
  })
})

/** Our frame's size now, as `buttonsWatched` writes it. */
async function sizeNow(player: RoomPlayer): Promise<string> {
  const { width = 0, height = 0 } = (await seen(player)).frame ?? {}
  return `${String(Math.round(width))} x ${String(Math.round(height))}`
}

for (const client of ['old', 'new'] as const satisfies readonly Client[]) {
  test(`stays larger through a turn and the battle's end in the ${client} client`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client)
    await started(player)
    await topOnScene(player, 'before the turn')
    const size = await sizeNow(player)
    await watchButtons(player)
    await playTo(player, '|turn|2')
    await topOnScene(player, 'after the turn')
    expect(await rule(player)).toBeDefined()
    await coversNothing(player, 'after the turn')
    await forfeit(player)
    await topOnScene(player, "after the battle's end")
    await coversNothing(player, "after the battle's end")
    // The frame had one size at each of the browser's frames in between.
    const saw = await buttonsWatched(player)
    expect(saw.sizes).toEqual([size])
    expect(saw.frames).toBeGreaterThan(3)
    expect(saw.covered).toEqual([])
    await shoot(player.s, `${client}-ended`)
    await done(stack, player)
  })

  test(`takes its rule away with the frame in the ${client} client`, async ({ browser }) => {
    const player = await atPreview(browser, stack, client)
    await started(player)
    await expect.poll(() => rule(player)).toBeDefined()
    await player.game.getByRole('button', { name: "Back to Showdown's view" }).click()
    await expect.poll(() => rule(player)).toBeUndefined()
    await button(player).click()
    await expect.poll(() => rule(player)).toBeDefined()
    await goHome(player)
    await expect.poll(() => rule(player)).toBeUndefined()
    await goBack(player)
    await expect.poll(() => rule(player)).toBeDefined()
    await forfeit(player)
    await done(stack, player)
  })
}

/** Reloads Showdown's page and starts the game again with the button, from the kept file. */
async function reloaded(player: RoomPlayer, offers: 'Larger' | 'Smaller'): Promise<void> {
  const { s, room, tabs } = player
  await tabs.reload(s)
  await expect(s.locator(`#room-${room} .battle-controls button`).first()).toBeVisible(STEP)
  await button(player).click()
  await expect(player.game.locator('#game canvas')).toBeVisible(STEP)
  await expect(sizeButton(player)).toHaveText(offers, STEP)
}

test('keeps the size over a reload of the page', async ({ browser }) => {
  const player = await atPreview(browser, stack, 'old')
  await started(player)
  await reloaded(player, 'Smaller')
  await topOnScene(player, 'larger after a reload')
  expect(await rule(player)).toBeDefined()
  await sizeButton(player).click()
  await expect(sizeButton(player)).toHaveText('Larger')
  await reloaded(player, 'Larger')
  await topOnScene(player, "today's place after a reload")
  expect(await rule(player)).toBeUndefined()
  await forfeit(player)
  await done(stack, player)
})
