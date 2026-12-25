// Black 2 in the new client where Showdown draws the lead's buttons into the scene (#248): the frame
// clears them while the game waits for turn 1, and comes back with the keys. The setup is that of
// live-room-client.spec.ts, with a drawn picture for the game.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { pickFile } from './live-room-page.ts'
import { seen } from './live-room-seen.ts'
import {
  atPreview,
  button,
  drawInScene,
  forfeit,
  IN_SCENE,
  onScene,
  pickLeadInScene,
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
