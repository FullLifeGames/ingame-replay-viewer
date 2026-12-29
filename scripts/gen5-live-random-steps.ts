// One menu of the live run of a scripted Random Battle at a time (#269, `--random`): a film of the
// game up to the menu, which holds each foe's send-in, then both parties from main RAM, the foe's
// Pokémon against the server's (gen5-live-random-foes.ts), and the pick by keys or taps with the
// page's choice against it. A placeholder in front, a foe the game lacks or one that differs is a
// miss. scripts/gen5-live.ts plays them.
import { shot } from './gen5-live-page.ts'
import type * as Random from './gen5-live-random-battle.ts'
import { foeMisses } from './gen5-live-random-foes.ts'
import { gameFoes } from './gen5-live-random-read.ts'
import {
  checkParties,
  compared,
  type Ctx,
  feed,
  met,
  type ModuleLike,
  picked,
  waitMenu,
} from './gen5-live-steps.ts'
import { film } from './gen5-live-transform-film.ts'
import { miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** What the run's plays read of the run and its module. */
export type RandomCtx = Ctx<Random.RandomRun, ModuleLike & Pick<typeof Random, 'scenesIn'>>

/** The foe's party in main RAM against the server's. */
async function checkFoes(ctx: RandomCtx, name: string): Promise<void> {
  const game = await gameFoes(ctx.page, ctx.numbers, ctx.at)
  const view = ctx.run.foes(ctx.numbers)
  const held = game.map(
    ({ species, level, gender, hp }) => `${species} L${String(level)} ${gender} ${String(hp)}%`,
  )
  const misses = foeMisses(game, view)
  for (const each of misses) miss(ctx, `${name} foes: ${each}`)
  const verdict = misses.length === 0 ? 'as the server' : 'differs'
  log(`${name} foes: ${held.join(', ')}; shown ${view.shown.join(', ')}; ${verdict}`)
}

/** The menu of the near player's open request: its film, its frame and both parties. */
async function atMenu(ctx: RandomCtx, name: string): Promise<void> {
  const rqid = ctx.run.game.live.p1.request?.rqid
  await film(ctx, name, rqid)
  if (!(await waitMenu(ctx, rqid))) throw new Error(`${name}: no menu`)
  await shot(ctx.page, ctx.frames, `menu-${name}`)
  await checkParties(ctx, name)
  await checkFoes(ctx, name)
  for (const scene of ctx.module.scenesIn(ctx.run.game.live.p1.log)) met(ctx, scene)
  // A foe of the first menu that had not shown when the page came showed while the game booted.
  if (ctx.menus === 1 && ctx.run.foes(ctx.numbers).shown.length > ctx.run.held) met(ctx, 'boot')
}

const nameOf = (ctx: RandomCtx) => `m${String(ctx.menus + 1)}-t${String(ctx.run.turn())}`

/** Plays `act`: the menu with its checks, then the pick. */
export async function playRandom(ctx: RandomCtx, act: Random.RandomAct): Promise<void> {
  const name = nameOf(ctx)
  await feed(ctx)
  await atMenu(ctx, name)
  const got = await picked(ctx, act.menu, act.option.game, name)
  compared(ctx, name, got, act.option.choice)
  ctx.run.send(act.option.choice)
  await feed(ctx)
}

/** The menu after the plan's last pick, with the same checks. */
export async function lastMenu(ctx: RandomCtx): Promise<void> {
  await feed(ctx)
  if (ctx.run.request() !== undefined) await atMenu(ctx, `${nameOf(ctx)}-last`)
}
