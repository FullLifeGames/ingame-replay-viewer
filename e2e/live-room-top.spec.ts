// Black 2's top screen alone in the battle room of Showdown's own client (#257), old and new, in
// Chromium and Firefox: the picture stands over the real scene and every button of Showdown's stays
// free, so the player picks there. "Both screens" and "Top screen" change between the views, "Side
// by side" and "Stacked" where both stand, and the browser keeps both choices. The setup is that of
// live-room-client.spec.ts, with a drawn picture for the game.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { fake, pickFile } from './live-room-page.ts'
import { seen } from './live-room-seen.ts'
import {
  atPreview,
  bothScreens,
  button,
  drawInScene,
  forfeit,
  IN_SCENE,
  nextPreview,
  onScene,
  type RoomPlayer,
  setLayout,
  topOnScene,
  watchKeys,
} from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'

/** Full HD, a scaled laptop's window and half of one. */
const WINDOWS = [
  { width: 1600, height: 945 },
  { width: 1536, height: 729 },
  { width: 768, height: 729 },
] as const

test.skip(
  !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)

test.describe.configure({ timeout: 300_000 })

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(300_000)
  stack = await startRoomStack()
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

async function leave(player: RoomPlayer): Promise<void> {
  await forfeit(player)
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(player.tabs.aborted).toEqual([])
  expect(player.tabs.errors).toEqual([])
  await player.tabs.context.close()
}

/** Showdown's buttons in the room, by their words, whose box crosses the frame's. One that is
 * scrolled out of the window is in nobody's way. */
const covered = ({ s, room }: RoomPlayer) =>
  s.evaluate((id) => {
    interface Shown {
      readonly textContent: string
      getBoundingClientRect(): Box
      getClientRects(): { readonly length: number }
    }
    const { document, innerWidth, innerHeight } = globalThis as unknown as {
      document: { querySelectorAll(selector: string): Iterable<Shown> }
      innerWidth: number
      innerHeight: number
    }
    const [frame] = [...document.querySelectorAll('#irv-room')].map((each) =>
      each.getBoundingClientRect(),
    )
    const crosses = (a: Box, b: Box) =>
      a.left < b.left + b.width &&
      b.left < a.left + a.width &&
      a.top < b.top + b.height &&
      b.top < a.top + a.height
    const view = { left: 0, top: 0, width: innerWidth, height: innerHeight }
    const shown = [...document.querySelectorAll(`#room-${id} button`)]
      .filter((each) => each.getClientRects().length > 0)
      .map((each) => ({ text: each.textContent.trim(), box: each.getBoundingClientRect() }))
      .filter(({ box }) => crosses(box, view))
    if (frame === undefined || shown.length === 0) return ['no frame, or no button of Showdown']
    return shown.filter(({ box }) => crosses(box, frame)).map(({ text }) => text)
  }, room)

/** No button of Showdown lies under the frame, in each of the windows. */
async function allFree(player: RoomPlayer, when: string): Promise<void> {
  for (const size of WINDOWS) {
    const name = `${when}, ${String(size.width)} x ${String(size.height)}`
    await player.s.setViewportSize(size)
    await topOnScene(player, name)
    await expect.poll(() => covered(player), { message: name }).toEqual([])
  }
  await player.s.setViewportSize({ width: 1600, height: 900 })
  await topOnScene(player, when)
}

/** The picture is the top screen alone, whole, and fills the frame's height beside the bar. */
async function topPicture(player: RoomPlayer): Promise<void> {
  await expect
    .poll(async () => (await fake(player.inFrame)).sets.at(-1))
    .toEqual(['melonds_screen_layout', 'Top Only'])
  const box = await player.game.locator('#game canvas').boundingBox()
  const { frame } = await seen(player)
  if (box === null || frame === undefined) throw new Error('no picture')
  expect(box.width / box.height).toBeCloseTo(4 / 3, 1)
  expect(box.height).toBeGreaterThanOrEqual(0.99 * (frame.height - 4))
  const bar = await player.game.locator('#room-bar').boundingBox()
  expect(bar?.x ?? 0).toBeGreaterThanOrEqual(box.x + box.width)
}

/** The chat keeps the player's text and the focus, and no key and no tap reaches the game. */
async function theChatKeepsTheKeys(player: RoomPlayer): Promise<void> {
  const { s, game } = player
  const chat = s.locator(`#room-${player.room} .textbox:visible`).last()
  await chat.click()
  await s.keyboard.type('good luck')
  const at = await game.locator('#game canvas').boundingBox()
  if (at === null) throw new Error('no picture')
  await s.mouse.click(at.x + at.width / 2, at.y + at.height / 2)
  expect((await seen(player)).focus).toBe('room')
  const text = await chat.evaluate((field) => {
    const { value, textContent } = field as unknown as { value?: string; textContent: string }
    return value ?? textContent
  })
  expect(text).toContain('good luck')
  const keys = await watchKeys(player)
  for (const key of ['ArrowRight', 'x']) await s.keyboard.press(key)
  expect((await keys()).game).toEqual([])
  // With the focus in the frame, as after a press of a button in the bar, they reach no game either.
  await game.locator('#room-lines').click()
  await game.locator('#room-sound').click()
  await game.locator('#room-sound').click()
  await game.locator('html').evaluate(() => {
    const { document } = globalThis as unknown as { document: { activeElement: { blur(): void } } }
    document.activeElement.blur()
  })
  for (const key of ['ArrowRight', 'x', 'Enter']) await s.keyboard.press(key)
  expect((await keys()).game).toEqual(['ArrowRight', 'x', 'Enter'])
  expect((await fake(player.inFrame)).inputs).toEqual([])
}

for (const client of ['old', 'new'] as const) {
  test(`shows the top screen alone over the ${client} client's scene, its buttons free`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client)
    const { s, game } = player
    await button(player).click()
    await expect(game.getByRole('button', { name: 'Both screens' })).toBeVisible({
      timeout: 60_000,
    })

    await test.step('the lead’s buttons and those of turn 1 stay free', async () => {
      await allFree(player, 'before the lead')
      await pickFile(player.inFrame)
      await player.pickLead()
      await expect(game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
      await topPicture(player)
      await allFree(player, 'after the lead')
      expect(await seen(player)).toMatchObject({ line: false, muted: true })
    })

    await test.step('the chat keeps the keys', async () => {
      await theChatKeepsTheKeys(player)
    })

    await test.step('both screens take keys and taps, and the top screen comes back', async () => {
      const before = (await fake(player.inFrame)).frame
      await bothScreens(player)
      // Beside each other in this wide window.
      await onScene(player, false, 'both screens')
      await expect.poll(() => laidOut(player)).toBe('Left/Right')
      await s.keyboard.press('x')
      await game.locator('#game canvas').click()
      expect((await fake(player.inFrame)).inputs).toEqual(['x', 'tap'])
      await game.getByRole('button', { name: 'Top screen' }).click()
      await topOnScene(player, 'the top screen again')
      await topPicture(player)
      await s.keyboard.press('x')
      const after = await fake(player.inFrame)
      expect(after.inputs).toEqual(['x', 'tap'])
      expect(after.frame).toBeGreaterThan(before)
      expect(player.loads()).toBe(1)
    })
    await leave(player)
  })
}

/** With LIVE_ROOM_FRAMES set to a folder, writes what the player sees there. */
const FRAMES = process.env.LIVE_ROOM_FRAMES

async function shoot({ s, client }: RoomPlayer, name: string): Promise<void> {
  if (FRAMES === undefined) return
  const browser = s.context().browser()?.browserType().name() ?? 'browser'
  await s.screenshot({ path: join(FRAMES, `${browser}-${client}-${name}.png`) })
}

/** The layout the page asked the core for last. */
const laidOut = async ({ inFrame }: RoomPlayer) => (await fake(inFrame)).sets.at(-1)?.[1]

/** Both screens beside each other on the scene, with no button of Showdown under them. */
async function sideBySide(player: RoomPlayer, when: string): Promise<void> {
  await expect.poll(() => laidOut(player), { message: when }).toBe('Left/Right')
  await expect.poll(() => covered(player), { message: when }).toEqual([])
}

/** The game started in the room, which shows both screens. */
async function inBoth(player: RoomPlayer): Promise<void> {
  const { game } = player
  await button(player).click()
  await expect(game.getByRole('button', { name: 'Both screens' })).toBeVisible({ timeout: 60_000 })
  await pickFile(player.inFrame)
  await player.pickLead()
  await expect(game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await bothScreens(player)
}

for (const client of ['old', 'new'] as const) {
  test(`stands both screens as chosen, in the ${client} client's next battle too`, async ({
    browser,
  }) => {
    const first = await atPreview(browser, stack, client)
    await inBoth(first)
    await test.step('a wide window has them side by side, and "Stacked" goes down', async () => {
      await onScene(first, false, 'by the window')
      await sideBySide(first, 'by the window')
      await shoot(first, 'side')
      await first.game.getByRole('button', { name: 'Stacked' }).click()
      await onScene(first, true, 'stacked')
      await expect.poll(() => laidOut(first)).toBe('Top/Bottom')
      await shoot(first, 'stacked')
    })
    await test.step('"Side by side" holds in half a screen too', async () => {
      await first.game.getByRole('button', { name: 'Side by side' }).click()
      await onScene(first, false, 'side by side')
      await sideBySide(first, 'side by side')
      await first.s.setViewportSize({ width: 768, height: 729 })
      await sideBySide(first, 'side by side in half a screen')
    })

    const next = await nextPreview(stack, first)
    await button(next).click()
    await expect(next.game.getByRole('button', { name: 'Top screen' })).toBeVisible({
      timeout: 60_000,
    })
    await next.pickLead()
    await expect(next.game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
    await next.s.setViewportSize({ width: 768, height: 729 })
    await sideBySide(next, 'the next battle')
    await expect(next.game.getByRole('button', { name: 'Stacked' })).toBeVisible()
    await leave(next)
  })
}

/** Runs in our page's frame before its own scripts: the browser refuses its store there. */
function refuseStore(): void {
  const scope = globalThis as unknown as { top: unknown; self: unknown }
  if (scope.self === scope.top) return
  Object.defineProperty(scope, 'localStorage', {
    configurable: true,
    get: () => {
      throw new Error('refused')
    },
  })
}

test('opens with the top screen where the browser refuses its store', async ({ browser }) => {
  const player = await atPreview(browser, stack, 'new', {
    before: async (context) => {
      await context.addInitScript(refuseStore)
    },
  })
  await inBoth(player)
  await expect(player.game.getByRole('button', { name: 'Top screen' })).toBeVisible()
  await leave(player)
})

/** Runs in our page's frame: a pad whose first button the spec holds. */
function plugPad(): void {
  const scope = globalThis as unknown as {
    padHeld: boolean
    navigator: { getGamepads: () => unknown[] }
  }
  scope.navigator.getGamepads = () => [{ index: 0, buttons: [{ pressed: scope.padHeld }] }]
}

/** Presses the pad's button once, over a few of the game's reads of it. */
async function pressPad({ game, s }: RoomPlayer): Promise<void> {
  const hold = (held: boolean) =>
    game.locator('html').evaluate((_, down) => {
      ;(globalThis as unknown as { padHeld: boolean }).padHeld = down
    }, held)
  await hold(true)
  await s.waitForTimeout(100)
  await hold(false)
  await s.waitForTimeout(100)
}

test('lets no pad reach the game while the top screen shows', async ({ browser }) => {
  const player = await atPreview(browser, stack, 'new')
  const { game } = player
  await inBoth(player)
  await game.locator('html').evaluate(plugPad)
  await pressPad(player)
  expect((await fake(player.inFrame)).inputs).toEqual(['pad'])
  await game.getByRole('button', { name: 'Top screen' }).click()
  await topOnScene(player, 'the top screen')
  await pressPad(player)
  expect((await fake(player.inFrame)).inputs).toEqual(['pad'])
  await leave(player)
})

for (const way of IN_SCENE) {
  test(`opens with both screens where Showdown draws its buttons into the scene ${way.how}`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, 'new')
    const { game } = player
    await drawInScene(player, way)
    await button(player).click()
    await expect(game.locator('#room-pick')).toBeVisible({ timeout: 60_000 })
    const view = game.getByRole('button', { name: 'Top screen' })
    await expect(view).toBeDisabled()
    await expect(view).toHaveAttribute('title', /lie in the picture/)
    await onScene(player, false, 'at the prompt')
    await setLayout(player, null)
    await leave(player)
  })
}
