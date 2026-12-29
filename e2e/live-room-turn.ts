// Red against Blue at turn 1 on the local server, with the add-on and the drawn game in Red's room,
// for the specs of a pick made among Showdown's own buttons (#247, #270).
import {
  type Browser,
  type BrowserContext,
  expect,
  type FrameLocator,
  type Page,
} from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import type { RealClient } from '../scripts/gen5-live-practice-driver.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { drawGame, pickFile } from './live-room-page.ts'
import type { RoomStack } from './live-room-stack.ts'
import { battle, bothWindows, onePc } from './live-room-windows.ts'

export const SHOWDOWNS_VIEW = "Back to Showdown's view"
export const STEP = { timeout: 60_000 }

/** Red's turn 1 with the game in the room. */
export async function gameAtTurnOne(red: Page): Promise<FrameLocator> {
  const game = red.frameLocator('#irv-room iframe')
  await red.locator('#irv-play').click()
  await expect(game.locator('#room-back')).toBeEnabled(STEP)
  await pickFile({ page: red, game, faults: [] })
  await expect(game.locator('#game canvas')).toBeVisible(STEP)
  return game
}

/** Clicks `selector` in Showdown's view, then goes back to the game. */
export async function inShowdown(red: Page, game: FrameLocator, selector: string): Promise<void> {
  await game.getByRole('button', { name: SHOWDOWNS_VIEW }).click()
  await red.locator(selector).first().click(STEP)
  await red.locator('#irv-play').click()
}

/** A battle between Red and Blue at turn 1, with the drawn game in Red's room. `before` readies the
 * browser before its first tab. */
export async function atBattle(
  stack: RoomStack,
  browser: Browser,
  client: RealClient,
  before?: (context: BrowserContext) => Promise<void>,
) {
  const { tabs, errors } = await onePc(stack, browser, client)
  await before?.(tabs.context)
  await drawGame(tabs.context)
  const [team] = packedTeams()
  if (team === undefined) throw new Error('no sample team')
  const { red, blue } = await bothWindows(tabs)
  await battle(client, red, blue, team)
  const room = new URL(red.url()).pathname.slice(1)
  const game = await gameAtTurnOne(red)
  return { tabs, errors, red, blue, room, game }
}

/** Ends the battle, and holds that nothing outside the client's own went wrong. */
export async function leave(
  stack: RoomStack,
  client: RealClient,
  at: Awaited<ReturnType<typeof atBattle>>,
): Promise<void> {
  await clientFlow(client).send(at.red, '/forfeit', at.room)
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(at.tabs.aborted).toEqual([])
  expect([...at.tabs.errors, ...at.errors]).toEqual([])
  await at.tabs.context.close()
}
