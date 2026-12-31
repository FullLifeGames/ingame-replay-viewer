// The films of the live run of copied moves (#262, `--transform`): frames of the game while a page
// opens its battle and while a round changes a Pokémon's picture, which no menu shows.
// scripts/gen5-live-transform-steps.ts takes them.
import { waitFrames } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import type { BaseCtx } from './gen5-live-steps.ts'
import { LOOK_MS, pause } from './gen5-live-waits.ts'

/** The frames of a film apart, and how many it takes at most. */
const FILM_EVERY = 45
const FILM_SHOTS = 600

/** Where the page stands as a film looks: at the menu of `rqid` or stopped it is over, and before
 * the game has begun the frames would stand still. */
async function sight(ctx: BaseCtx, rqid: number | undefined): Promise<'over' | 'wait' | 'shoot'> {
  const now = await livePage(ctx.page).progress()
  if (now?.phase === 'stopped' || (now?.phase === 'menu' && now.rqid === rqid)) return 'over'
  return now?.phase === 'loading' || now?.phase === 'waiting' ? 'wait' : 'shoot'
}

/** Frames of the game named `<name>-<i>` until the menu of request `rqid` stands; their names. */
export async function film(ctx: BaseCtx, name: string, rqid: number | undefined) {
  const names: string[] = []
  for (let i = 1; i <= FILM_SHOTS && Date.now() < ctx.deadline; i += 1) {
    const seen = await sight(ctx, rqid)
    if (seen === 'over') break
    if (seen === 'wait') await pause(LOOK_MS)
    else {
      await waitFrames(ctx.page, FILM_EVERY)
      const frame = `${name}-${String(i).padStart(3, '0')}`
      await shot(ctx.page, ctx.frames, frame)
      names.push(frame)
    }
  }
  return names
}
