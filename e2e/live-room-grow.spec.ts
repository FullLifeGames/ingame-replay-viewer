// A low window of Showdown's own clients in a battle with Black 2 (#270). The new client draws its
// buttons into the scene there, the old one in a dark strip over the scene's foot. While the window
// grows, no frame of the browser's shows our frame over a button that stands under the scene, with a
// page that takes its time to answer. In the old client's low window the lead takes a click and the
// game then shows both screens. The setup is that of live-room-client.spec.ts, with a drawn picture
// for the game.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { type BrowserContext, expect, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { ROOM_QUERY } from '../src/web/live/room-port.ts'
import { pickFile } from './live-room-page.ts'
import { covered, crossingFrame, seen } from './live-room-seen.ts'
import {
  atPreview,
  button,
  type Client,
  forfeit,
  onScene,
  type RoomPlayer,
  stackedScreens,
  topOnScene,
} from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'

const WIDTH = 1100
/** Both clients draw their buttons over the scene in it. */
const LOW = 560
/** Both draw them under it. */
const GROWN = 620
/** How long the page's words take, as from a page that is busy with the game. */
const SLOW_MS = 400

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

/** Runs in each document before its own scripts: in our frame alone, every message of its ports
 * goes out late, in its order. */
function slowPorts([query, ms]: readonly [string, number]): void {
  const scope = globalThis as unknown as {
    location: { search: string }
    MessagePort: { prototype: { postMessage: (this: unknown, ...args: unknown[]) => void } }
    setTimeout(then: () => void, ms: number): void
  }
  if (!scope.location.search.includes(query)) return
  const { prototype } = scope.MessagePort
  const own = prototype.postMessage
  prototype.postMessage = function (...args: unknown[]) {
    scope.setTimeout(() => {
      own.apply(this, args)
    }, ms)
  }
}

const slowly = (context: BrowserContext) =>
  context.addInitScript(slowPorts, [ROOM_QUERY, SLOW_MS] as const).then(() => undefined)

/** What the watch saw since its start: the browser's frames with our frame in sight and Showdown's
 * buttons under the scene, and the buttons that ours lay over then, by the window's height. */
interface Watched {
  frames: number
  covered: string[]
}

/** Runs in Showdown's page, with `crossingFrame` handed on: looks at each of the browser's frames,
 * after the add-on's own look at it. */
function watchButtons(id: string, crossing: (id: string) => string[]): void {
  interface Shown {
    getBoundingClientRect(): Box
  }
  const scope = globalThis as unknown as {
    irvWatched: Watched
    innerHeight: number
    document: { querySelector(selector: string): Shown | null }
    getComputedStyle(element: Shown): { visibility: string }
    requestAnimationFrame(look: () => void): void
  }
  const { document } = scope
  scope.irvWatched = { frames: 0, covered: [] }
  const underScene = (): boolean => {
    const scene = document.querySelector(`#room-${id} .battle`)?.getBoundingClientRect()
    const words = document.querySelector(`#room-${id} .battle-controls .whatdo`)
    if (scene === undefined || words === null) return false
    return words.getBoundingClientRect().top >= scene.top + scene.height
  }
  const look = () => {
    const frame = document.querySelector('#irv-room')
    if (frame !== null && scope.getComputedStyle(frame).visibility === 'visible' && underScene()) {
      const watched = scope.irvWatched
      watched.frames += 1
      for (const text of crossing(id)) watched.covered.push(`${String(scope.innerHeight)}: ${text}`)
    }
    scope.requestAnimationFrame(look)
  }
  scope.requestAnimationFrame(look)
}

const watch = ({ s, room }: RoomPlayer) =>
  s.evaluate(`(${watchButtons.toString()})(${JSON.stringify(room)}, ${crossingFrame.toString()})`)

/** What the watch saw since the last call. */
const watched = ({ s }: RoomPlayer): Promise<Watched> =>
  s.evaluate(() => {
    const scope = globalThis as unknown as { irvWatched: Watched }
    const saw = scope.irvWatched
    scope.irvWatched = { frames: 0, covered: [] }
    return saw
  })

/** Brings the window to `height` in steps of `by` px, each shown for some of the browser's frames. */
async function growTo({ s }: RoomPlayer, height: number, by: number): Promise<void> {
  for (let now = LOW + by; now <= height; now += by) {
    await s.setViewportSize({ width: WIDTH, height: now })
    await s.waitForTimeout(100)
  }
}

async function leave(player: RoomPlayer): Promise<void> {
  await forfeit(player)
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(player.tabs.aborted).toEqual([])
  expect(player.tabs.errors).toEqual([])
  await player.tabs.context.close()
}

/** A player in turn 1 whose browser keeps "Stacked", with the top screen showing. */
async function atStacked(player: RoomPlayer): Promise<void> {
  await button(player).click()
  await pickFile(player.inFrame)
  await player.pickLead()
  await expect(player.game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await topOnScene(player, 'at turn 1')
  await stackedScreens(player)
  await onScene(player, true, 'both screens, stacked')
  await player.game.getByRole('button', { name: 'Top screen' }).click()
  await topOnScene(player, 'the top screen again')
}

for (const client of ['old', 'new'] as const satisfies readonly Client[]) {
  test(`covers no button of the ${client} client while a low window grows`, async ({ browser }) => {
    const player = await atPreview(browser, stack, client, { before: slowly })
    const { s } = player
    await atStacked(player)
    await s.setViewportSize({ width: WIDTH, height: LOW })
    await onScene(player, true, 'both screens in the low window')
    await watch(player)
    for (const by of [GROWN - LOW, 10]) {
      await test.step(`in steps of ${String(by)} px`, async () => {
        await growTo(player, GROWN, by)
        await topOnScene(player, 'the top screen in the grown window')
        // Past the page's answer.
        await s.waitForTimeout(2 * SLOW_MS)
        const saw = await watched(player)
        process.stdout.write(
          `${client} client, ${String(by)} px: ${String(saw.frames)} frames of the browser's\n`,
        )
        expect(saw.covered).toEqual([])
        expect(saw.frames).toBeGreaterThan(3)
        expect(await covered(player)).toEqual([])
        await s.setViewportSize({ width: WIDTH, height: LOW })
        await onScene(player, true, 'the low window again')
        await watched(player)
      })
    }
    await leave(player)
  })
}

// Scene: the player plays in the old client in a low window from Team Preview on.
test('leaves the lead free in the old client’s low window, then shows both screens', async ({
  browser,
}) => {
  const player = await atPreview(browser, stack, 'old')
  const { s, game } = player
  await s.setViewportSize({ width: WIDTH, height: LOW })
  await button(player).click()
  await expect(game.locator('#room-pick')).toBeVisible({ timeout: 60_000 })
  await onScene(player, false, 'at the prompt')
  await pickFile(player.inFrame)
  await expect(button(player)).toHaveText('Back to Black 2')
  await expect.poll(async () => (await seen(player)).frame).toBeUndefined()
  // A click that anything of ours lay over would wait here.
  await s.locator(clientFlow('old').lead(0)).first().click({ timeout: 10_000 })
  // In a window this low the old client folds its moves behind "Attack" and "Switch".
  await expect(s.locator('.battle-controls button[name="selectMove"]')).toBeVisible({
    timeout: 60_000,
  })
  await expect(game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await onScene(player, true, 'both screens at turn 1')
  await expect.poll(async () => (await seen(player)).focus).toBe('game')
  await expect(game.locator('#room-view')).toBeDisabled()
  await leave(player)
})
