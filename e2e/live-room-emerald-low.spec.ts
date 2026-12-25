// Emerald in the new client where Showdown draws the lead's buttons into the scene (#248): the frame
// clears them once the game is built and waits for turn 1, and comes back with the keys. The setup is
// that of live-room-emerald-client-play.spec.ts, with the dump and the module's outputs.
import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import { atEmerald, leave, missingForStack, onScene } from './live-room-emerald-client.ts'
import { chooseFile } from './live-room-parent.ts'
import { seen } from './live-room-seen.ts'
import {
  button,
  drawInScene,
  forfeit,
  IN_SCENE,
  pickLeadInScene,
  setLayout,
} from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { DUMP, missingForModule } from './wasm-hook.ts'

const missing = missingForStack()
test.skip(missing !== undefined, missing ?? '')
test.skip(() => missingForModule().length > 0, 'no dump or build outputs')

test.describe.configure({ timeout: 600_000 })

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(600_000)
  stack = await startRoomStack({ emerald: true })
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

for (const way of IN_SCENE) {
  test(`leaves the lead's buttons free ${way.how}, and comes back at turn 1`, async ({
    browser,
  }) => {
    const player = await atEmerald(browser, stack, { client: 'new' })
    const { game, inFrame } = player
    await drawInScene(player, way)
    await button(player).click()
    await expect(game.locator('#room-pick')).toBeVisible({ timeout: 60_000 })
    await chooseFile(inFrame, 'dump.gba', readFileSync(DUMP))
    await expect(button(player)).toHaveText('Back to Emerald', { timeout: 120_000 })
    await pickLeadInScene(player)
    await onScene(player, 'at turn 1')
    await expect.poll(async () => (await seen(player)).focus).toBe('game')
    expect(await seen(player)).toMatchObject({ line: true, muted: true })
    await expect(button(player)).toBeHidden()
    await setLayout(player, null)
    await forfeit(player)
    await leave(stack, player)
  })
}
