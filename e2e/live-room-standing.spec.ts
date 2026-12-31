// A pick made on Showdown that stands after a reload (#270), in Showdown's own client, old and new,
// in Chromium and Firefox: Red picks a move, reloads the tab and presses the button, and the bar
// says that the pick stands. It names no place, since the pick may have been the game's. Showdown's
// Cancel takes the line away. Red plays against Blue, who picks nothing, so the turn stays open. The
// last tests press after a reload in a low window, where Showdown draws its buttons into the scene,
// and no frame may show while the page reads the battle. A drawn picture stands for the game.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type FrameLocator, type Page, test } from '@playwright/test'

import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { CATCHING_UP } from '../src/web/gen5/live-words.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import { wayLines } from '../src/web/practice/live-said.ts'
import { pickFile } from './live-room-page.ts'
import { frameShowed, seen, watchFrame } from './live-room-seen.ts'
import { atPreview, bothScreens, button, forfeit, playTo, setLayout } from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { atBattle, inShowdown, leave, STEP } from './live-room-turn.ts'
import { SHOWDOWN_BUTTONS } from './live-room-windows.ts'

// The drawn game never comes to its first menu, so the page says in both views that Black 2 starts.
const { showdown, unknown } = wayLines('Black 2')
const OWN = showdown.starting
/** After the reload: the pick may have been made in the game. */
const HELD = unknown.starting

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

/** The press of "Play in Black 2" after a reload, and the game that stands. The page may have kept
 * the game file. */
async function playAgain(red: Page, game: FrameLocator): Promise<void> {
  await red.locator('#irv-play').click()
  await expect(game.locator('#room-back')).toBeEnabled(STEP)
  const prompt = game.locator('#room-pick')
  const canvas = game.locator('#game canvas')
  await expect(prompt.or(canvas).first()).toBeVisible(STEP)
  if (await prompt.isVisible()) await pickFile({ page: red, game, faults: [] })
  await expect(canvas).toBeVisible(STEP)
}

for (const client of ['old', 'new'] as const) {
  test(`says after a reload that the pick stands, in the ${client} client`, async ({ browser }) => {
    const at = await atBattle(stack, browser, client)
    const { red, game, tabs } = at
    const line = game.locator('#above-game p')
    const { moves, cancel } = SHOWDOWN_BUTTONS[client]

    await inShowdown(red, game, moves)
    await expect(line).toHaveText(OWN, STEP)
    await tabs.reload(red)
    await expect(red.locator('#irv-play')).toHaveText('Play in Black 2', STEP)
    await playAgain(red, game)

    await expect(line).toHaveText(HELD, STEP)
    await expect(line).toBeVisible()
    await bothScreens({ game })
    await expect(line).toHaveText(HELD, STEP)

    await inShowdown(red, game, cancel)
    await expect(line).toHaveText('', STEP)
    await leave(stack, client, at)
  })

  // Scene: the player reloads at turn 2 in a low window and presses the button, with the game file
  // kept, so the page has nothing to ask for.
  test(`shows no frame while the page reads the battle, in the ${client} client`, async ({
    browser,
  }) => {
    const player = await atPreview(browser, stack, client)
    const { s, tabs, game } = player
    await button(player).click()
    await pickFile(player.inFrame)
    await player.pickLead()
    await expect(game.locator('#game canvas')).toBeVisible(STEP)
    await playTo(player, '|turn|2')
    await tabs.reload(s)
    await expect(button(player)).toHaveText('Play in Black 2', STEP)
    await s.setViewportSize({ width: 1100, height: 560 })
    if (client === 'new') await setLayout(player, null)
    await s.evaluate(watchFrame)
    await button(player).click()
    await expect(game.locator('#room-where')).toHaveText(roomWords(CATCHING_UP), STEP)
    // Past the moment the add-on gives a page that says nothing of its wait.
    await s.waitForTimeout(3000)
    await expect(game.locator('#room-pick')).toBeHidden()
    expect((await seen(player)).frame).toBeUndefined()
    expect(await frameShowed(s)).toBe(false)
    await forfeit(player)
    expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
    expect(tabs.aborted).toEqual([])
    expect(tabs.errors).toEqual([])
    await tabs.context.close()
  })
}
