// The panel of the sceneries in Showdown's battle room as the run presses it (#273): the button that
// opens it, a place's tile, the walk's button at the top, the word at the foot, and "Forget the game
// file". The pictures for a look show the room alone, without Showdown's page around it.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { livePage } from './gen5-live-page.ts'
import { log } from './gen5-page.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import { shownText, waitFor } from './live-room-game.ts'

const PANEL = '#room-sceneries'
const TOP = `${PANEL} .sceneries-top`
const STANDS_MS = 60_000
const SHOT_MS = 30_000

/** Opens or closes the panel. */
export async function panelOpen({ game }: RoomBattle, open: boolean): Promise<void> {
  const button = game.locator('#room-scenery')
  const is = async () => (await button.getAttribute('aria-expanded')) === String(open)
  if (!(await is())) await button.click()
  await waitFor(`the panel ${open ? 'open' : 'closed'}`, is)
}

/** Scrolls the open list back to its first places, where a walk begins. */
export const listTop = ({ game }: RoomBattle): Promise<void> =>
  game.locator(`${PANEL} .sceneries-given`).scrollIntoViewIfNeeded()

/** Presses the tile of `place` in the open panel. */
export async function choose({ game }: RoomBattle, place: string): Promise<void> {
  const tile = game.locator(`${PANEL} label:has(input[value="${place}"])`)
  await tile.scrollIntoViewIfNeeded()
  await tile.click()
}

/** The scenery that the game shows, once no change is on its way. */
export async function standing({ game }: RoomBattle): Promise<string> {
  const now = async () => {
    const { changing, scenery } = (await livePage(game).progress()) ?? {}
    return changing === true ? undefined : scenery
  }
  return waitFor('the scenery in the game', now, STANDS_MS)
}

/** Presses the walk's button, which has to say `word`. */
export async function pressWalk({ game }: RoomBattle, word: string): Promise<void> {
  await game.locator(`${TOP} button:has-text("${word}")`).click()
}

/** The word at the foot on when a choice counts; empty where it counts at once. */
export const footWord = ({ game }: RoomBattle): Promise<string> =>
  shownText(game, `${PANEL} .sceneries-foot > p`)

/** "Forget the game file", behind the file's name in the bar. */
export async function forgetFile({ game }: RoomBattle): Promise<void> {
  const forget = game.locator('#room-forget')
  if (!(await forget.isVisible())) await game.locator('#room-name').click()
  await forget.click()
  await waitFor('the word on the forgotten file', async () => !(await forget.isVisible()))
}

/** The room alone as the player sees it, as `review-<name>.png` among the run's pictures. */
export async function roomShot({ run }: RoomBattle, name: string): Promise<void> {
  const { frames } = run.options
  mkdirSync(frames, { recursive: true })
  const path = join(frames, `review-${name}.png`)
  const room = run.red.locator('#irv-room')
  await room.screenshot({ path, timeout: SHOT_MS }).catch((error: unknown) => {
    log(`no picture ${name}: ${String(error).split('\n')[0] ?? ''}`)
  })
}
