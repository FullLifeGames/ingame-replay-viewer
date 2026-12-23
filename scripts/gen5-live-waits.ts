// What every live run's plays wait for and count in Black 2 (#177, #178): the frames after a menu,
// the page's choice, the menu it leaves, both parties read at a menu, whether a pick goes by touch,
// and a miss. The single, double and conditions runs (gen5-live-steps.ts) and the practice run
// (gen5-live-practice-steps.ts) share them. Each of those two waits for its own menu: the runs
// against the simulator for the request they sent, the practice run for whichever the add-on's
// store brings.
import type { Page } from '@playwright/test'

import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { LiveChoice } from '../src/live/choice.ts'
import type { Menu } from '../src/gen5/menu.ts'
import { stallWatch, waitFrames } from './gen5-live-controls.ts'
import { TOUCH_EVERY } from './gen5-live-double.ts'
import { livePage, type Orders, partyCheck } from './gen5-live-page.ts'
import { log } from './gen5-page.ts'

/** Frames from the page's word `menu` to the first key or tap: the game draws the menu a few
 * frames after its command. */
export const MENU_FRAMES = 120
/** Frames the game may take to answer the last key or tap, and to show a printed line. */
export const ANSWER_FRAMES = 900
/** Wall time between two looks at the page. */
export const LOOK_MS = 250
/** Wall time a menu may take to come after the last one: a turn's blocks take a few minutes. */
export const MENU_WAIT_MS = 15 * 60_000

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Records a miss, which fails the run at its end. */
export const miss = (ctx: { readonly misses: string[] }, what: string) => {
  ctx.misses.push(what)
  log(`MISS ${what}`)
}

/** How long a look at a stopped page's game takes. */
const HALTED_MS = 3_000

/** The frames the game still plays in `ms`: none once the page stopped and paused it (#185). */
export async function framesIn(page: Page, ms = HALTED_MS): Promise<number> {
  const live = livePage(page)
  const before = await live.frames()
  await pause(ms)
  return (await live.frames()) - before
}

/** The frames the game takes to draw the menu the page stands at, which `ctx` then counts. */
export async function settleMenu(page: Page, ctx: { menus: number }): Promise<void> {
  await waitFrames(page, MENU_FRAMES)
  ctx.menus += 1
}

/** Whether a pick goes by touch: the party lists always, a turn's menu one time in `TOUCH_EVERY`,
 * counted by the menus so far. */
export const byTouch = (menus: number, menu: Menu) => menu !== 'turn' || menus % TOUCH_EVERY === 0

/** The page's next choice after `count`, within ANSWER_FRAMES; throws when the frames stand still
 * (stallWatch). */
export async function choiceAfter(page: Page, count: number): Promise<LiveChoice | undefined> {
  const live = livePage(page)
  const watch = stallWatch(page)
  const start = await live.frames()
  for (;;) {
    const list = await live.choices()
    if (list.length > count) return list[count]
    const frame = await live.frames()
    if (frame > start + ANSWER_FRAMES) return undefined
    await watch.look(frame)
    await pause(LOOK_MS)
  }
}

/** Waits until the page left the menu of request `rqid`; false when it stopped or the deadline
 * passed. */
export async function leftMenu(
  page: Page,
  deadline: number,
  rqid: number | undefined,
): Promise<boolean> {
  const live = livePage(page)
  const watch = stallWatch(page)
  for (;;) {
    const now = await live.progress()
    if (now?.phase === 'stopped' || Date.now() > deadline) return false
    if (now?.phase !== 'menu' || now.rqid !== rqid) return true
    await watch.look(await live.frames())
    await pause(LOOK_MS)
  }
}

/** What a read of the parties counts, and what it keeps between reads. */
export interface PartyTally {
  readonly numbers: Bw2Numbers
  readonly at: { server?: number }
  readonly misses: string[]
  parties: { checked: number; same: number }
}

/** Both parties at the menu, read from main RAM and compared with `orders`. */
export async function readParties(
  page: Page,
  ctx: PartyTally,
  orders: (numbers: ReplayNumbers) => Orders,
  name: string,
): Promise<void> {
  const { line, ok } = await partyCheck(page, ctx.numbers, orders(ctx.numbers), ctx.at)
  ctx.parties.checked += 1
  if (ok) ctx.parties.same += 1
  else miss(ctx, `${name} parties: ${line}`)
  log(`${name} parties: ${line}`)
}
