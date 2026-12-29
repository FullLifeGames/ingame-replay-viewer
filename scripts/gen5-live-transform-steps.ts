// One act of the live run of copied moves and the Choice lock at a time (#241, `--transform`): the
// menu, the parties, the front's moves in main RAM against Showdown's request, the clients' copies
// against the simulator (#262) and the list beside the game against the rows of the log so far, then
// the picks the game must refuse and the pick that goes out. A refusal is met when the page handed
// out no choice, its menu of the same request stood again and it printed no line of ours; the frames
// hold the game's words. A scene of a pick is met when the menu held what the request lists and the
// page handed out the choice. The frames take their names from the turn's scene: the menu's stands
// as the screen before the pick, FIGHT's list as the screen the pick's keys open. The opening up to
// the first menu and the rounds that change a picture are filmed as well. `--taunt` (#272) plays its
// steps the same way and holds the frames of its two refusals against each other
// (gen5-live-taunt-steps.ts). scripts/gen5-live.ts plays both.
import { join } from 'node:path'

import { waitFrames } from './gen5-live-controls.ts'
import { clientMons, menuSlots, pageList, shot } from './gen5-live-page.ts'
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
import { wordsRound } from './gen5-live-taunt-steps.ts'
import type * as TransformBattle from './gen5-live-transform-battle.ts'
import { film } from './gen5-live-transform-film.ts'
import {
  clientsMiss,
  listMiss,
  movesMiss,
  namesMimic,
  printedOurs,
} from './gen5-live-transform-verdict.ts'
import { hook } from './gen5-moment-follow.ts'
import { log } from './gen5-page.ts'

/** What the run's plays read of the run and its module. */
export type TransformCtx = Ctx<TransformBattle.TransformRun, ModuleLike>

/** The window of the frame that shows the list beside the game, and the frames until it stands. */
const WIDE = { width: 1280, height: 800 }
const RESIZED = 120

/** The front's moves, the clients' copies and the list at the open menu; true when the moves are the
 * request's and the copies the simulator's. */
async function checkMenu(ctx: TransformCtx, name: string): Promise<boolean> {
  const at = ctx.run.menu(ctx.numbers)
  const slots = await menuSlots(ctx.page, ctx.numbers, at.front.monId)
  const moves = movesMiss(slots, at.front.moves)
  if (moves === undefined) log(`${name} moves: ${String(slots.length)}, as the request`)
  else miss(ctx, `${name} moves: ${moves}`)
  const held = await clientMons(
    ctx.page,
    ctx.numbers,
    at.clients.map(({ monId }) => monId),
  )
  const copies = clientsMiss(held, at.clients)
  if (copies === undefined) log(`${name} copies: as the simulator`)
  else miss(ctx, `${name} copies: ${copies}`)
  const list = listMiss(await pageList(ctx.page), at.list)
  if (list !== undefined) miss(ctx, `${name} list: ${list}`)
  else {
    log(`${name} list: ${at.list.heading}, as the log so far`)
    if (namesMimic(at.list)) met(ctx, 'list')
  }
  return moves === undefined && copies === undefined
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

/** Each pick of `act` that the game must refuse, then the words of two refusals where the step
 * holds them against each other. */
async function allRefused(ctx: TransformCtx, act: TransformBattle.TransformAct, name: string) {
  for (const refusal of act.refusals) await refused(ctx, refusal, name)
  if (act.words !== undefined) wordsRound(ctx, act.words)
}

/** The film of the round that `act`'s pick started, where its step names one. */
async function filmRound(ctx: TransformCtx, { film: name }: TransformBattle.TransformAct) {
  if (name === undefined) return
  const turn = String(ctx.run.turn())
  await film(ctx, `${name}-t${turn}`, ctx.run.game.live.p1.request?.rqid)
}

/** The film of the battle's opening, up to the first menu of request `rqid`. */
async function filmOpening(ctx: TransformCtx, rqid: number | undefined): Promise<void> {
  if (ctx.menus === 0) await film(ctx, 'opening', rqid)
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
  await filmOpening(ctx, rqid)
  if (!(await waitMenu(ctx, rqid))) throw new Error(`${name}: no menu`)
  await shot(ctx.page, ctx.frames, `menu-${name}`)
  await checkParties(ctx, name)
  const held = await checkMenu(ctx, name)
  await allRefused(ctx, act, name)
  const got = await picked(ctx, 'turn', act.option.game, name)
  const out = compared(ctx, name, got, act.option.choice)
  ctx.run.send(act.option.choice)
  await feed(ctx)
  await filmRound(ctx, act)
  if (held && out) for (const one of act.scenes) met(ctx, one)
}

/** A frame of the whole page in a wide window, where the list stands beside the game. */
export async function besideShot(ctx: TransformCtx): Promise<void> {
  await ctx.page.setViewportSize(WIDE)
  await waitFrames(ctx.page, RESIZED)
  await ctx.page.screenshot({ path: join(ctx.frames, 'page-beside.png') })
  log('the page with the list beside the game: page-beside.png')
}
