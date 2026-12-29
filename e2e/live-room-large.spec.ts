// The larger battle in Showdown's battle room (#268), old client and new, in Chromium and Firefox:
// the add-on's wider column with our page in it, which says the size and draws into the frame. A
// drawn picture stands for Black 2. Emerald's part stops at the prompt for the game file, so it needs
// its build outputs and no dump. With LIVE_ROOM_FRAMES set to a folder, the tests write pictures of
// what the player sees.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { atEmerald, missingForStack } from './live-room-emerald-client.ts'
import { pickFile } from './live-room-page.ts'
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

const FRAMES = process.env.LIVE_ROOM_FRAMES
const WINDOWS = [
  { width: 1280, height: 720, black2: [512, 384] },
  { width: 1600, height: 900, black2: [768, 576] },
  { width: 1920, height: 1080, black2: [768, 576] },
] as const
/** Showdown's chat and its list of users, which the frame must leave free. */
const CHAT_PARTS =
  '.battle-log, .battle-log-add, .chat-log-add, .battle-userlist, .userlist, .textbox'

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

async function shoot(page: Page, name: string): Promise<void> {
  if (FRAMES === undefined) return
  mkdirSync(FRAMES, { recursive: true })
  const browser = page.context().browser()?.browserType().name() ?? 'browser'
  await page.screenshot({ path: join(FRAMES, `${browser}-large-${name}.png`) })
}

/** Runs in Showdown's page: the parts at `selector` in the room that show and cross our frame. */
function partsUnder([room, selector]: readonly [string, string]): string[] {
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
  return parts
    .filter((each) => {
      const box = each.getBoundingClientRect()
      return (
        box.left < frame.left + frame.width - 0.5 &&
        frame.left < box.left + box.width - 0.5 &&
        box.top < frame.top + frame.height - 0.5 &&
        frame.top < box.top + box.height - 0.5
      )
    })
    .map((each) => each.className || each.textContent.trim())
}

const under = ({ s, room }: RoomPlayer, selector: string) =>
  s.evaluate(partsUnder, [room, selector] as const)

/** The frame lies over no button, no line of the chat and no field of Showdown's. */
async function coversNothing(player: RoomPlayer, message: string): Promise<void> {
  await expect.poll(() => under(player, 'button'), { message }).toEqual([])
  await expect.poll(() => under(player, CHAT_PARTS), { message }).toEqual([])
}

/** The size of the picture in our page. */
async function picture({ game }: Pick<RoomPlayer, 'game'>, at = '#screen'): Promise<number[]> {
  const box = await game.locator(at).boundingBox()
  return box === null ? [] : [Math.round(box.width), Math.round(box.height)]
}

const sizeButton = ({ game }: Pick<RoomPlayer, 'game'>) => game.locator('#room-size')

/** Black 2 runs in the room after the lead, with the larger frame. */
async function started(player: RoomPlayer): Promise<void> {
  await button(player).click()
  await pickFile(player.inFrame)
  await player.pickLead()
  await expect(player.game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await expect(sizeButton(player)).toHaveText('Smaller', { timeout: 60_000 })
}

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

/** A popup and an info box of Showdown's lie over the frame. */
async function showdownsBoxes(player: RoomPlayer): Promise<void> {
  const { s, room } = player
  await openPopup(player)
  await expect.poll(() => popupAbove(player)).toBe(true)
  await closePopup(player)
  await s.locator(`#room-${room} .battle-controls .has-tooltip:visible`).first().hover()
  const tip = s.locator('#tooltipwrapper .tooltip').first()
  await expect(tip).toBeVisible()
  const onTop = await tip.evaluate((element) => {
    const { document } = globalThis as unknown as {
      document: { elementFromPoint(x: number, y: number): unknown }
    }
    const box = element as unknown as {
      getBoundingClientRect(): Box
      contains(other: unknown): boolean
    }
    const { left, top, width, height } = box.getBoundingClientRect()
    return box.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  })
  expect(onTop).toBe(true)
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

async function done(player: RoomPlayer): Promise<void> {
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(player.tabs.aborted).toEqual([])
  expect(player.tabs.errors).toEqual([])
  await player.tabs.context.close()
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
    await done(player)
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
  await done(player)
})
