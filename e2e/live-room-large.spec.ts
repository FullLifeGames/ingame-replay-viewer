// The larger battle in Showdown's battle room (#268), old client and new, in Chromium and Firefox:
// the add-on's wider column with our page in it, which says the size and draws into the frame. A
// drawn picture stands for Black 2. Emerald's part stops at the prompt for the game file, so it
// needs its build outputs and no dump. With LIVE_ROOM_FRAMES set to a folder, the tests write
// pictures of what the player sees.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { atEmerald, missingForStack } from './live-room-emerald-client.ts'
import { coversNothing, done, picture, shoot, sizeButton, started } from './live-room-large-page.ts'
import { seen } from './live-room-seen.ts'
import {
  atPreview,
  button,
  type Client,
  closePopup,
  forfeit,
  nextPreview,
  onScene,
  openPopup,
  popupAbove,
  type RoomPlayer,
  topOnScene,
} from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { SHOWDOWN_BUTTONS } from './live-room-windows.ts'

const WINDOWS = [
  { width: 1280, height: 720, black2: [512, 384] },
  { width: 1600, height: 900, black2: [768, 576] },
  { width: 1920, height: 1080, black2: [768, 576] },
] as const
test.skip(
  !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)

test.describe.configure({ timeout: 300_000 })

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(300_000)
  stack = await startRoomStack({ emerald: missingForStack() === undefined })
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

/** Whether the battle's log shows its last line. */
const atLogsEnd = ({ s, room }: RoomPlayer) =>
  s.evaluate((id) => {
    const { document } = globalThis as unknown as {
      document: {
        querySelector(selector: string): {
          scrollTop: number
          scrollHeight: number
          clientHeight: number
        }
      }
    }
    const log = document.querySelector(`#room-${id} .battle-log`)
    return log.scrollHeight - log.scrollTop - log.clientHeight < 3
  }, room)

/** The player writes `text` in the battle's chat, and sees it as the log's last line. */
async function chats(player: RoomPlayer, text: string): Promise<void> {
  const { s, room } = player
  const field = s.locator(`#room-${room} .textbox:visible`).last()
  await field.click()
  await s.keyboard.type(text)
  await s.keyboard.press('Enter')
  await expect(s.locator(`#room-${room} .battle-log`)).toContainText(text)
  await expect.poll(() => atLogsEnd(player), { message: `the log's end after ${text}` }).toBe(true)
}

/** Each window has the frame on the scene, free of Showdown's parts, with its picture. */
async function eachWindow(player: RoomPlayer, client: Client): Promise<void> {
  const { s } = player
  for (const { width, height, black2 } of WINDOWS) {
    const message = `${client} client at ${String(width)} x ${String(height)}`
    await s.setViewportSize({ width, height })
    await topOnScene(player, message)
    await expect.poll(() => picture(player), { message }).toEqual([...black2])
    expect((await seen(player)).larger, message).toBeDefined()
    await coversNothing(player, message)
    await chats(player, `hello at ${String(width)}`)
    await shoot(s, `${client}-${String(width)}`)
  }
  await s.setViewportSize({ width: 1600, height: 900 })
}

/** Runs in Showdown's page: whether `element` lies above all else where it crosses our frame,
 * `under` if it does not, and `apart` where the two do not cross. Showdown's info box takes no
 * pointer (`pointer-events: none` in its battle.css), so `elementFromPoint` passes through it: it
 * takes one for this look alone. */
function liesAbove(element: unknown): 'above' | 'under' | 'apart' {
  const { document } = globalThis as unknown as {
    document: {
      querySelector(selector: string): { getBoundingClientRect(): Box } | null
      elementFromPoint(x: number, y: number): unknown
    }
  }
  const tip = element as {
    getBoundingClientRect(): Box
    contains(other: unknown): boolean
    readonly style: { pointerEvents: string }
  }
  const box = tip.getBoundingClientRect()
  const frame = document.querySelector('#irv-room')?.getBoundingClientRect()
  if (frame === undefined) return 'apart'
  const crossing = (start: number, size: number, from: number, length: number) => {
    const low = Math.max(start, from)
    const high = Math.min(start + size, from + length)
    return high > low ? (low + high) / 2 : undefined
  }
  const x = crossing(box.left, box.width, frame.left, frame.width)
  const y = crossing(box.top, box.height, frame.top, frame.height)
  if (x === undefined || y === undefined) return 'apart'
  const before = tip.style.pointerEvents
  tip.style.pointerEvents = 'auto'
  const found = document.elementFromPoint(x, y)
  tip.style.pointerEvents = before
  return tip.contains(found) ? 'above' : 'under'
}

/** A popup and an info box of Showdown's lie over the frame. */
async function showdownsBoxes(player: RoomPlayer): Promise<void> {
  const { s, room } = player
  await openPopup(player)
  await expect.poll(() => popupAbove(player)).toBe(true)
  await closePopup(player)
  await s.locator(`#room-${room} .battle-controls .has-tooltip:visible`).first().hover()
  const tip = s.locator('#tooltipwrapper .tooltip').first()
  await expect(tip).toBeVisible()
  expect(await tip.evaluate(liesAbove)).toBe('above')
}

/** Both screens, beside each other and stacked, and back to the top one. */
async function bothScreensEachWay(player: RoomPlayer, client: Client): Promise<void> {
  const { s, game } = player
  await game.getByRole('button', { name: 'Both screens' }).click()
  await onScene(player, true, 'both screens beside each other', 'side')
  await expect(sizeButton(player)).toHaveText('Smaller')
  await coversNothing(player, 'both screens beside each other')
  await shoot(s, `${client}-side`)
  await game.getByRole('button', { name: 'Stacked' }).click()
  await onScene(player, true, 'both screens stacked')
  await shoot(s, `${client}-stacked`)
  await game.getByRole('button', { name: 'Side by side' }).click()
  await onScene(player, true, 'side by side again', 'side')
  await game.getByRole('button', { name: 'Top screen' }).click()
  await topOnScene(player, 'the top screen again')
}

/** "Smaller" gives today's place, and a new battle keeps it. */
async function smaller(player: RoomPlayer, client: Client): Promise<void> {
  await sizeButton(player).click()
  await expect(sizeButton(player)).toHaveText('Larger')
  await topOnScene(player, "today's place")
  expect((await seen(player)).larger).toBeUndefined()
  expect((await picture(player))[1]).toBeLessThan(400)
  await chats(player, 'smaller now')
  await shoot(player.s, `${client}-smaller`)
  const next = await nextPreview(stack, player)
  await button(next).click()
  await next.pickLead()
  await expect(sizeButton(next)).toHaveText('Larger', { timeout: 60_000 })
  await topOnScene(next, 'the next battle')
  expect((await seen(next)).larger).toBeUndefined()
  await sizeButton(next).click()
  await expect(sizeButton(next)).toHaveText('Smaller')
  await topOnScene(next, 'larger again')
  expect((await seen(next)).larger).toBeDefined()
  await forfeit(next)
}

for (const client of ['old', 'new'] as const satisfies readonly Client[]) {
  test(`shows Black 2 larger in the ${client} client and covers nothing`, async ({ browser }) => {
    const player = await atPreview(browser, stack, client)
    await started(player)
    await eachWindow(player, client)
    await showdownsBoxes(player)
    // The first move takes a click in the larger frame's room.
    await player.s
      .locator(`#room-${player.room} ${SHOWDOWN_BUTTONS[client].moves}`)
      .first()
      .click({ timeout: 10_000 })
    await chats(player, 'after my pick')
    await bothScreensEachWay(player, client)
    await smaller(player, client)
    await done(stack, player)
  })
}

test('shows Emerald’s place larger, at its prompt, and smaller again', async ({ browser }) => {
  test.skip(missingForStack() !== undefined, missingForStack() ?? '')
  const player = await atEmerald(browser, stack, { client: 'new' })
  await button(player).click()
  await expect(player.game.locator('#room-pick')).toBeVisible({ timeout: 60_000 })
  await player.pickLead()
  await expect(sizeButton(player)).toHaveText('Smaller', { timeout: 60_000 })
  for (const { width, height } of WINDOWS.slice(1)) {
    await player.s.setViewportSize({ width, height })
    await expect.poll(() => picture(player, '#screen')).toEqual([720, 480])
    await coversNothing(player, `Emerald at ${String(width)}`)
    await shoot(player.s, `emerald-${String(width)}`)
  }
  await sizeButton(player).click()
  await expect(sizeButton(player)).toHaveText('Larger')
  await expect.poll(() => picture(player, '#screen')).toEqual([480, 320])
  expect((await seen(player)).larger).toBeUndefined()
  await forfeit(player)
  await done(stack, player)
})
