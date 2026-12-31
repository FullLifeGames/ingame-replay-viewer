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
import { framesIn, frameShowed, seen, watchFrame } from './live-room-seen.ts'
import {
  atPreview,
  battleInScene,
  button,
  drawInScene,
  forfeit,
  IN_SCENE,
  nextPreview,
  onScene,
  pickLeadInScene,
  pickMoveInScene,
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
  expect(await frameShowed(player.s)).toBe(false)
  expect(await framesIn(player.game, 5000)).toBeGreaterThan(1)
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
  const { s, tabs, game } = player
  await player.pickLead()
  await playTo(player, '|turn|2')
  await tabs.reload(s)
  await expect(button(player)).toHaveText('Play in Black 2', { timeout: 60_000 })
  await s.setViewportSize(way.size)
  await setLayout(player, way.layout)
  await expect(battleInScene(player)).toBeVisible({ timeout: 60_000 })
  await button(player).click()
  await expect(game.locator('#room-pick')).toBeVisible({ timeout: 60_000 })
  await pickFile(player.inFrame)
  await expect(game.locator('#room-where')).toHaveText(roomWords(CATCHING_UP), { timeout: 60_000 })
  await expect.poll(async () => (await seen(player)).frame).toBeUndefined()
  await expect(button(player)).toHaveText('Back to Black 2 Black 2 is catching up.')
  await pickMoveInScene(player)
  await setLayout(player, null)
  await forfeit(player)
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(tabs.aborted).toEqual([])
  expect(tabs.errors).toEqual([])
  await tabs.context.close()
})

// Scene: the same with a kept file, so the frame never had a place in sight when the game starts
// (#270). The core of Black 2 needs the browser's animation frames, which the drawn game does not.
for (const way of IN_SCENE) {
  test(`runs the page of a game that starts out of sight ${way.how}`, async ({ browser }) => {
    const player = await atPreview(browser, stack, 'new')
    const { s, tabs, game } = player
    await button(player).click()
    await pickFile(player.inFrame)
    await expect(game.locator('#room-name')).toBeEnabled({ timeout: 60_000 })
    await player.pickLead()
    await playTo(player, '|turn|2')
    await s.setViewportSize(way.size)
    await setLayout(player, way.layout)
    await tabs.reload(s)
    await expect(button(player)).toHaveText('Play in Black 2', { timeout: 60_000 })
    await expect(battleInScene(player)).toBeVisible({ timeout: 60_000 })
    await s.evaluate(watchFrame)
    await button(player).click()
    await expect(button(player)).toHaveText('Back to Black 2 Black 2 is catching up.', {
      timeout: 60_000,
    })
    await expect(game.locator('#room-where')).toHaveText(roomWords(CATCHING_UP), {
      timeout: 60_000,
    })
    expect(await framesIn(game, 5000)).toBeGreaterThan(1)
    expect(await frameShowed(s)).toBe(false)
    await pickMoveInScene(player)
    await setLayout(player, null)
    await forfeit(player)
    expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
    expect(tabs.aborted).toEqual([])
    expect(tabs.errors).toEqual([])
    await tabs.context.close()
  })
}
