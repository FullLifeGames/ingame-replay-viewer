// One act of the live run of copied moves and the Choice lock at a time (#241, `--transform`): the
// menu, the parties, the front's moves in main RAM against Showdown's request and the list beside
// the game against the rows of the log so far, then the picks the game must refuse and the pick that
// goes out. A refusal is met when the page handed out no choice, its menu of the same request stood
// again and it printed no line of ours; the frames hold the game's words. A scene of a pick is met
// when the menu held what the request lists and the page handed out the choice. The frames take
// their names from the turn's scene: the menu's stands as the screen before the pick, FIGHT's list
// as the screen the pick's keys open. scripts/gen5-live.ts plays them.
import { join } from 'node:path'

import { waitFrames } from './gen5-live-controls.ts'
import { menuSlots, pageList, shot } from './gen5-live-page.ts'
import {
  checkParties,
  compared,
  type Ctx,
  feed,
  gameRefused,
  met,
  type ModuleLike,
  picked,
  waitMenu,
} from './gen5-live-steps.ts'
import { miss } from './gen5-live-waits.ts'
import type * as TransformBattle from './gen5-live-transform-battle.ts'
import { listMiss, movesMiss, namesImposter, printedOurs } from './gen5-live-transform-verdict.ts'
import { hook } from './gen5-moment-follow.ts'
import { log } from './gen5-page.ts'

/** What the run's plays read of the run and its module. */
export type TransformCtx = Ctx<TransformBattle.TransformRun, ModuleLike>

/** The window of the frame that shows the list beside the game, and the frames until it stands. */
const WIDE = { width: 1280, height: 800 }
const RESIZED = 120

/** The front's moves and the list at the open menu; true when the moves are the request's. */
async function checkMenu(ctx: TransformCtx, name: string): Promise<boolean> {
  const at = ctx.run.menu(ctx.numbers)
  const slots = await menuSlots(ctx.page, ctx.numbers, at.front.monId)
  const moves = movesMiss(slots, at.front.moves)
  if (moves === undefined) log(`${name} moves: ${String(slots.length)}, as the request`)
  else miss(ctx, `${name} moves: ${moves}`)
  const list = listMiss(await pageList(ctx.page), at.list)
  if (list !== undefined) miss(ctx, `${name} list: ${list}`)
  else {
    log(`${name} list: ${at.list.heading}, as the log so far`)
    if (namesImposter(at.list)) met(ctx, 'list')
  }
  return moves === undefined
}

/** A pick the game must refuse in its own words, with no line of ours. */
async function refused(
  ctx: TransformCtx,
  refusal: TransformBattle.TransformAct['refusals'][number],
  name: string,
): Promise<void> {
  log(`${name}: ${refusal.move} must be refused`)
  await gameRefused(ctx, refusal, name)
  const { marks } = await hook(ctx.page).runReport()
  if (printedOurs(marks)) miss(ctx, `${name}: ${refusal.scene}: the page printed a line of ours`)
}

/** Plays `act`: the menu, its checks, the picks to be refused, then the pick that goes out. */
export async function playTransform(
  ctx: TransformCtx,
  act: TransformBattle.TransformAct,
): Promise<void> {
  const scene = act.scenes[0] ?? act.refusals[0]?.scene ?? 'pick'
  const name = `t${String(ctx.run.turn())}-${scene}`
  await feed(ctx)
  const rqid = ctx.run.game.live.p1.request?.rqid
  if (!(await waitMenu(ctx, rqid))) throw new Error(`${name}: no menu`)
  await shot(ctx.page, ctx.frames, `menu-${name}`)
  await checkParties(ctx, name)
  const held = await checkMenu(ctx, name)
  for (const refusal of act.refusals) await refused(ctx, refusal, name)
  const got = await picked(ctx, 'turn', act.option.game, name)
  const out = compared(ctx, name, got, act.option.choice)
  ctx.run.send(act.option.choice)
  await feed(ctx)
  if (held && out) for (const one of act.scenes) met(ctx, one)
}

/** A frame of the whole page in a wide window, where the list stands beside the game. */
export async function besideShot(ctx: TransformCtx): Promise<void> {
  await ctx.page.setViewportSize(WIDE)
  await waitFrames(ctx.page, RESIZED)
  await ctx.page.screenshot({ path: join(ctx.frames, 'page-beside.png') })
  log('the page with the list beside the game: page-beside.png')
}
