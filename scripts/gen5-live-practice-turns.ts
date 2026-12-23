// The practice run's short form (#185, `--turns`): the game picks at each menu until that many
// picks stand in Showdown's battle, with none of the tab's scenes, and frames of the opening in
// place of the chance scenes' watch. scripts/gen5-live-practice.ts drives it.
import { livePage, shot } from './gen5-live-page.ts'
import { type OpenMenu, type PracticeCtx, stored } from './gen5-live-practice-steps.ts'
import type { ChanceWatch } from './gen5-live-practice-watch.ts'
import { LOOK_MS, miss, pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** How long Showdown may take to ask its next request after a pick. */
const STAND_MS = 120_000
/** A frame of the opening every this many game frames. */
const OPENING_EVERY = 150

/** The watch of a short run: frames of the game up to the first menu. */
export function openingWatch(ctx: PracticeCtx): ChanceWatch {
  let last = 0
  let shots = 0
  return {
    round: async () => {
      if (ctx.menus > 0) return
      const frame = await livePage(ctx.p).frames()
      if (frame - last < OPENING_EVERY) return
      last = frame
      shots += 1
      await shot(ctx.p, ctx.frames, `opening-${String(shots).padStart(2, '0')}`)
    },
    menu: () => undefined,
  }
}

/** Whether Showdown's battle moved on from the request of `open`, or ended. */
function movedOn(ctx: PracticeCtx, open: OpenMenu): boolean {
  const rqid = stored(ctx)?.request?.rqid
  return (rqid !== undefined && rqid !== open.rqid) || ctx.battle?.ended() === true
}

/** Whether the pick at `open` stands in Showdown's battle: Showdown asks another request, or the
 * battle ended on it. False once the page stopped, or after `ms`. */
export async function stands(ctx: PracticeCtx, open: OpenMenu, ms: number): Promise<boolean> {
  const until = Date.now() + ms
  for (;;) {
    if ((await livePage(ctx.p).progress())?.phase === 'stopped') return false
    if (movedOn(ctx, open)) return true
    if (Date.now() >= until) return false
    await pause(LOOK_MS)
  }
}

/** What a short run does at the battle: wait for a menu, pick in it, and look once it stood. */
export interface ShortActs {
  readonly next: () => Promise<OpenMenu | 'end'>
  readonly play: (open: OpenMenu) => Promise<void>
  readonly after?: (open: OpenMenu) => Promise<void>
}

/** Plays menus until `turns` picks stand in Showdown's battle; throws at a pick that does not
 * reach it, and misses a battle that ends first. */
export async function playShort(
  ctx: PracticeCtx,
  turns: number,
  { next, play, after }: ShortActs,
  ms = STAND_MS,
): Promise<void> {
  ctx.stood = 0
  while (ctx.stood < turns) {
    const open = await next()
    if (open === 'end') {
      miss(ctx, `the battle ended after ${String(ctx.stood)} of ${String(turns)} picks`)
      return
    }
    await play(open)
    if (!(await stands(ctx, open, ms)))
      throw new Error(`${open.name}: the pick did not reach Showdown`)
    ctx.stood += 1
    log(
      `${open.name}: the pick stands in Showdown's battle (${String(ctx.stood)} of ${String(turns)})`,
    )
    await after?.(open)
  }
}
