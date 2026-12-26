// Black 2 in the new client where Showdown draws the lead's buttons into the scene (#248): the frame
// clears them while the game waits for turn 1, and comes back with the keys. The setup is that of
// live-room-client.spec.ts, with a drawn picture for the game.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { CATCHING_UP } from '../src/web/gen5/live-words.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import { pickFile } from './live-room-page.ts'
import { seen } from './live-room-seen.ts'
import {
  atPreview,
  button,
  drawInScene,
  forfeit,
  IN_SCENE,
  nextPreview,
  onScene,
  pickLeadInScene,
  playTo,
  setLayout,
} from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'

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

for (const way of IN_SCENE) {
  test(`leaves the lead's buttons free ${way.how}, and comes back at turn 1`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, 'new')
    const { game } = player
    await drawInScene(player, way)
    await button(player).click()
    await expect(game.locator('#room-pick')).toBeVisible({ timeout: 60_000 })
    await onScene(player, false, 'at the prompt')
    await pickFile(player.inFrame)
    await expect(button(player)).toHaveText('Back to Black 2')
    await pickLeadInScene(player)
    await expect(game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
    await onScene(player, true, 'at turn 1')
    await expect.poll(async () => (await seen(player)).focus).toBe('game')
    expect(await seen(player)).toMatchObject({ line: true, muted: true })
    await expect(button(player)).toBeHidden()
    await setLayout(player, null)
    await forfeit(player)
    expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
    expect(player.tabs.aborted).toEqual([])
    expect(player.tabs.errors).toEqual([])
    await player.tabs.context.close()
  })
}

/** Runs in Showdown's page: notes whether our frame shows at any of the browser's frames from now
 * on. */
function watchFrame(): void {
  const scope = globalThis as unknown as {
    irvShowed: boolean
    document: { querySelector(selector: string): unknown }
    getComputedStyle(element: unknown): { visibility: string }
    requestAnimationFrame(look: () => void): void
  }
  scope.irvShowed = false
  const look = () => {
    const frame = scope.document.querySelector('#irv-room')
    if (frame !== null && scope.getComputedStyle(frame).visibility === 'visible') {
      scope.irvShowed = true
    }
    scope.requestAnimationFrame(look)
  }
  look()
}

// Scene: the browser keeps the game file, so from the press to the battle's start the page has
// nothing to ask for.
test('never lays the frame over the lead with a kept file', async ({ browser }) => {
  const [way] = IN_SCENE
  const first = await atPreview(browser, stack, 'new')
  await drawInScene(first, way)
  await button(first).click()
  await pickFile(first.inFrame)
  await pickLeadInScene(first)
  await expect(first.game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await setLayout(first, null)

  const player = await nextPreview(stack, first)
  await drawInScene(player, way)
  await player.s.evaluate(watchFrame)
  await button(player).click()
  await expect(button(player)).toHaveText('Back to Black 2')
  await expect(player.game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
  // Past the moment the add-on gives a page that says nothing of its wait.
  await player.s.waitForTimeout(3000)
  await expect(player.game.locator('#room-pick')).toBeHidden()
  const showed = () => (globalThis as unknown as { irvShowed: boolean }).irvShowed
  expect(await player.s.evaluate(showed)).toBe(false)
  await pickLeadInScene(player)
  await expect(player.game.locator('#game canvas')).toBeVisible({ timeout: 60_000 })
  await onScene(player, true, 'at turn 1')
  await setLayout(player, null)
  await forfeit(player)
  await player.tabs.context.close()
})

// Scene: the player reloads Showdown at turn 2 and presses the button (#260). The drawn game never
// gets to the turn, so the page says `waiting` from the picked file on.
test('leaves the move buttons free while the game goes to a later turn', async ({ browser }) => {
  const [way] = IN_SCENE
  const player = await atPreview(browser, stack, 'new')
  const { s, tabs, room, game } = player
  await player.pickLead()
  await playTo(player, '|turn|2')
  await tabs.reload(s)
  await expect(button(player)).toHaveText('Play in Black 2', { timeout: 60_000 })
  await s.setViewportSize(way.size)
  await setLayout(player, way.layout)
  const move = s.locator(`#room-${room} .overlay-controls button.movebutton:not(.disabled)`).first()
  await expect(move).toBeVisible({ timeout: 60_000 })
  await button(player).click()
  await expect(game.locator('#room-pick')).toBeVisible({ timeout: 60_000 })
  await pickFile(player.inFrame)
  await expect(game.locator('#room-where')).toHaveText(roomWords(CATCHING_UP), { timeout: 60_000 })
  await expect.poll(async () => (await seen(player)).frame).toBeUndefined()
  await expect(button(player)).toHaveText('Back to Black 2')
  // A click that anything of ours lay over would wait here.
  await move.click({ timeout: 10_000 })
  await setLayout(player, null)
  await forfeit(player)
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(tabs.aborted).toEqual([])
  expect(tabs.errors).toEqual([])
  await tabs.context.close()
})
