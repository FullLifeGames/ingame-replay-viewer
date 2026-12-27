// The game in Showdown's battle room as the run reads and presses it (#247): the frame as a
// `GamePage`, so every step of the live runs works on it, and what the room's page shows around the
// game. The battle comes from the page's own `irvAddon`, over the add-on's port.
import type { Frame, Page } from '@playwright/test'

import { RELAY_KEYS } from '../src/live/relay.ts'
import type { GamePage, Point } from './gen5-live-page.ts'
import { linkLine } from './gen5-live-practice-steps.ts'
import { ENDED } from './gen5-live-practice-verdict.ts'
import { LOOK_MS, pause } from './gen5-live-waits.ts'

const FRAME = '#irv-room iframe'
const INFO_BOX = '#tooltipwrapper .tooltip'
const PORT_MS = 60_000

/** Looks until `look` gives something but `false` and undefined; throws that `what` did not come
 * within `ms`. */
export async function waitFor<T>(
  what: string,
  look: () => Promise<T | false | undefined>,
  ms = PORT_MS,
): Promise<T> {
  const until = Date.now() + ms
  for (;;) {
    const got = await look()
    if (got !== false && got !== undefined) return got
    if (Date.now() >= until) throw new Error(`${what} did not come within ${String(ms / 1000)} s`)
    await pause(LOOK_MS)
  }
}

/** How long the page may take for the result once its game ended: it writes it at its next frame. */
const RESULT_MS = 5_000

/** The page's line once it names the result, or the one that stands after `ms`. */
export async function endLine(game: Pick<Page, 'locator'>, ms = RESULT_MS): Promise<string> {
  const until = Date.now() + ms
  for (;;) {
    const line = await linkLine(game)
    if (ENDED.test(line) || Date.now() >= until) return line
    await pause(LOOK_MS)
  }
}

/** The page of the game in the frame, with what the room adds. */
export interface RoomGame extends GamePage {
  readonly frame: Frame
  inside(at: Point): Promise<Point | string>
}

interface PointScope {
  document: {
    elementFromPoint(
      x: number,
      y: number,
    ): { id: string; tagName: string; className: string } | null
    querySelector(selector: string): unknown
  }
}

/** Runs in Showdown's page: the element over the frame at a point, or none. */
function overFrame([x, y, frame]: readonly [number, number, string]): string | undefined {
  const { document } = globalThis as unknown as PointScope
  const top = document.elementFromPoint(x, y)
  if (top !== null && top === document.querySelector(frame)) return undefined
  return top === null ? 'nothing' : `${top.tagName.toLowerCase()}.${top.className}`
}

/** The frame in the window `red`, once it stands there. */
export async function roomGame(red: Page): Promise<RoomGame> {
  const element = red.locator(FRAME)
  const handle = await element.elementHandle({ timeout: PORT_MS })
  const frame = await handle.contentFrame()
  if (!frame) throw new Error("the battle room has no frame with the game's page")
  return {
    frame,
    evaluate: frame.evaluate.bind(frame),
    locator: frame.locator.bind(frame),
    mouse: red.mouse,
    inside: async ({ x, y }) => {
      const over = await red.evaluate(overFrame, [x, y, FRAME] as const)
      if (over !== undefined) return over
      const box = await element.boundingBox()
      return box === null ? 'nothing' : { x: x - box.x, y: y - box.y }
    },
  }
}

/** The page's end of the add-on, as `evaluate` sees it. */
interface AddonScope {
  irvAddon: { battle(): unknown; sent(): { press: number } | undefined }
}

/** Brings `store` to the battle that the frame's page holds now. */
export async function refreshStore(game: GamePage, store: Map<string, unknown>): Promise<void> {
  const battle = await game.evaluate(() => (globalThis as unknown as AddonScope).irvAddon.battle())
  if (battle === undefined) store.delete(RELAY_KEYS.battle)
  else store.set(RELAY_KEYS.battle, battle)
}

/** The number of the last pick of the game that the add-on answered; none before the first. */
export const lastSent = (game: GamePage): Promise<number | undefined> =>
  game.evaluate(() => (globalThis as unknown as AddonScope).irvAddon.sent()?.press)

/** The words of `selector` as the player sees them: none where it is hidden, which `textContent`
 * would read all the same (#260). */
export async function shownText(game: Pick<Page, 'locator'>, selector: string): Promise<string> {
  const element = game.locator(selector)
  return (await element.isVisible()) ? (await element.innerText()).trim() : ''
}

/** The line above the game. */
export const lineAbove = (game: GamePage): Promise<string> => shownText(game, '#above-game p')

/** Whether the page asks for the game file: no picture of the run may show that. */
export const asksForFile = (game: GamePage): Promise<boolean> =>
  game.locator('#room-pick').isVisible()

/** Whether the room's page waits for a click to open the sound. */
export const asksForClick = (game: GamePage): Promise<boolean> =>
  game.locator('#room-note[data-kind="sound"]').isVisible()

/** The page's sentence that the game failed or stopped, if it shows one. */
export async function failedNote(game: GamePage): Promise<string | undefined> {
  const note = game.locator('#room-note:is([data-kind="failed"], [data-kind="stopped"])')
  return (await note.isVisible()) ? ((await note.textContent()) ?? '').trim() : undefined
}

/** The box of `selector` in Showdown's window, while it shows. */
async function shownBox(red: Pick<Page, 'locator'>, selector: string) {
  const element = red.locator(selector)
  return (await element.isVisible()) ? await element.boundingBox() : null
}

/** Adds a miss where Showdown's info box lies over our frame at the menu `menu` (#248): the player
 * plays by the game's keys there, and the box hides what the game asks. */
export async function checkBoxes(
  red: Pick<Page, 'locator'>,
  misses: string[],
  menu: string,
): Promise<void> {
  const [frame, box] = [await shownBox(red, '#irv-room'), await shownBox(red, INFO_BOX)]
  if (frame === null || box === null) return
  const apart =
    box.x >= frame.x + frame.width ||
    box.x + box.width <= frame.x ||
    box.y >= frame.y + frame.height ||
    box.y + box.height <= frame.y
  if (!apart) misses.push(`Showdown’s info box lay over the game at ${menu}`)
}
