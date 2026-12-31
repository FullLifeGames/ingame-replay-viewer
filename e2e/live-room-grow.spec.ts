// A low window of Showdown's own clients in a battle with Black 2 (#270). The new client draws its
// buttons into the scene there, the old one in a dark strip over the scene's foot. While the window
// grows, no frame of the browser's shows our frame over a button that stands under the scene, with a
// page that takes its time to answer. In the old client's low window the lead takes a click and the
// game then shows both screens. The same growth after presses in the page's bar whose words are still
// on their way. The same after a pick, with the other player still to pick: then Showdown shows the
// wait with its Cancel, in the old client in a box of its own. And the growth while a turn plays in
// the old client, with Skip and Timer alone in sight. The setup is that of live-room-client.spec.ts,
// with a drawn picture for the game.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { type Browser, type BrowserContext, expect, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { ROOM_QUERY } from '../src/web/live/room-port.ts'
import { pickFile } from './live-room-page.ts'
import { buttonsWatched, covered, type RoomWindow, seen, watchButtons } from './live-room-seen.ts'
import {
  atPreview,
  button,
  type Client,
  forfeit,
  onScene,
  pickMoveInScene,
  type RoomPlayer,
  stackedScreens,
  topOnScene,
} from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { atBattle, leave as leaveBattle, SHOWDOWNS_VIEW, STEP } from './live-room-turn.ts'
import { SHOWDOWN_BUTTONS } from './live-room-windows.ts'

const WIDTH = 1100
/** Both clients draw their buttons over the scene in it. */
const LOW = 560
/** Both draw them under it. */
const GROWN = 620
/** What takes a pick back in a low window: the new client draws a button of its own for it into the
 * scene. */
const CANCEL = {
  old: SHOWDOWN_BUTTONS.old.cancel,
  new: '.overlay-controls button[data-cmd="/cancelone"]',
} as const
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

/** Brings the window to `height` in steps of `by` px, each shown for some of the browser's frames. */
async function growTo({ s }: RoomWindow, height: number, by: number): Promise<void> {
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

/** Watches Showdown's buttons while the low window grows, in one step and in small ones; leaves it
 * low. */
async function growsClear(player: RoomWindow, name: string): Promise<void> {
  const { s } = player
  await watchButtons(player)
  for (const by of [GROWN - LOW, 10]) {
    await test.step(`in steps of ${String(by)} px`, async () => {
      await growTo(player, GROWN, by)
      await topOnScene(player, 'the top screen in the grown window')
      // Past the page's answer.
      await s.waitForTimeout(2 * SLOW_MS)
      const saw = await buttonsWatched(player)
      process.stdout.write(
        `${name}, ${String(by)} px: ${String(saw.frames)} frames of the browser's\n`,
      )
      expect(saw.covered).toEqual([])
      expect(saw.frames).toBeGreaterThan(3)
      expect(await covered(player)).toEqual([])
      await s.setViewportSize({ width: WIDTH, height: LOW })
      await onScene(player, true, 'the low window again')
      await buttonsWatched(player)
    })
  }
}

/** A player in turn 1 whose browser keeps "Stacked", with the top screen showing. */
async function atStacked(player: RoomPlayer): Promise<void> {
  await button(player).click()
  await pickFile(player.inFrame)
  await player.pickLead()
  await expect(player.game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await keepStacked(player)
}

/** The browser keeps "Stacked", and the top screen shows. */
async function keepStacked(player: RoomWindow & Pick<RoomPlayer, 'game'>): Promise<void> {
  await topOnScene(player, 'at turn 1')
  await stackedScreens(player)
  await onScene(player, true, 'both screens, stacked')
  await player.game.getByRole('button', { name: 'Top screen' }).click()
  await topOnScene(player, 'the top screen again')
}

/** Red's pick at turn 1 among Showdown's buttons in the low window, with both screens over it again
 * and Blue still to pick. */
async function pickedLow(
  browser: Browser,
  client: Client,
  before?: (context: BrowserContext) => Promise<void>,
) {
  const at = await atBattle(stack, browser, client, before)
  const { red, game, room } = at
  const player = { s: red, room, game }
  await keepStacked(player)
  await red.setViewportSize({ width: WIDTH, height: LOW })
  await onScene(player, true, 'both screens in the low window')
  await game.getByRole('button', { name: SHOWDOWNS_VIEW }).click()
  if (client === 'new') await pickMoveInScene(player)
  else {
    await red.locator('.battle-controls button[name="selectMove"]').click(STEP)
    await red.locator(SHOWDOWN_BUTTONS.old.moves).first().click(STEP)
  }
  await expect(red.locator(`#room-${room} ${CANCEL[client]}`).first()).toBeVisible(STEP)
  await red.locator('#irv-play').click()
  await onScene(player, true, 'both screens with the pick made')
  return { at, player }
}

for (const client of ['old', 'new'] as const satisfies readonly Client[]) {
  test(`covers no button of the ${client} client while a low window grows`, async ({ browser }) => {
    const player = await atPreview(browser, stack, client, { before: slowly })
    const { s } = player
    await atStacked(player)
    await s.setViewportSize({ width: WIDTH, height: LOW })
    await onScene(player, true, 'both screens in the low window')
    await growsClear(player, `${client} client`)
    await leave(player)
  })

  // Scene: the player goes to both screens and back and drags the window low and high again, all
  // before the page's word about the first press is there.
  test(`covers no button of the ${client} client while the page's words lag behind`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client, { before: slowly })
    const { s, game } = player
    await atStacked(player)
    for (const name of ['Both screens', 'Top screen'])
      await game.getByRole('button', { name }).click()
    await s.setViewportSize({ width: WIDTH, height: LOW })
    // The page heard of the low window, and its answer is on its way behind the presses' words.
    await game.locator('#room-view:disabled').waitFor()
    await watchButtons(player)
    await growTo(player, GROWN, GROWN - LOW)
    // Past the page's answers.
    await s.waitForTimeout(3 * SLOW_MS)
    const saw = await buttonsWatched(player)
    expect(saw.covered).toEqual([])
    expect(saw.frames).toBeGreaterThan(3)
    await topOnScene(player, 'the top screen in the grown window')
    expect(await covered(player)).toEqual([])
    await leave(player)
  })

  // Scene: the player picks a move in the low window, and Blue takes his time.
  test(`covers no Cancel of the ${client} client while the window grows after a pick`, async ({
    browser,
  }) => {
    const { at, player } = await pickedLow(browser, client, slowly)
    await growsClear(player, `${client} client after a pick`)
    // The window is low again, and the pick still stands: the button that takes it back is there.
    const cancel = player.s.locator(`#room-${player.room} ${CANCEL[client]}`)
    await expect(cancel.first()).toBeAttached()
    await leaveBattle(stack, client, at)
  })
}

// Scene: Blue has picked, and the player makes the low window higher while the turn plays. The old
// client then shows Skip and Timer alone, under the scene. The spec counts only while they show.
test('covers no Skip of the old client while a low window grows in a turn', async ({ browser }) => {
  const { at, player } = await pickedLow(browser, 'old')
  const { red, blue, room } = at
  const controls = red.locator(`#room-${room} .battle-controls`)
  const skip = controls.locator('button[name="skipTurn"]')
  await watchButtons(player)
  await blue.locator(SHOWDOWN_BUTTONS.old.moves).first().click(STEP)
  await expect(skip).toBeVisible(STEP)
  const from = Date.now()
  await expect(controls.locator('.whatdo, .controls')).toHaveCount(0)
  await growTo(player, GROWN, GROWN - LOW)
  await topOnScene(player, 'the top screen while the turn plays')
  const [grown, crossed, saw] = [
    Date.now() - from,
    await covered(player),
    await buttonsWatched(player),
  ]
  const plays = await skip.isVisible()
  await expect(skip).toBeHidden(STEP)
  process.stdout.write(
    `old client in a turn: the top screen after ${String(grown)} ms, ${String(saw.frames)} frames of the browser's; Skip showed for ${String(Date.now() - from)} ms\n`,
  )
  expect(plays, 'the turn still plays once the top screen stands').toBe(true)
  expect(crossed).toEqual([])
  expect(saw.covered).toEqual([])
  expect(saw.frames).toBeGreaterThan(3)
  await leaveBattle(stack, 'old', at)
})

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
