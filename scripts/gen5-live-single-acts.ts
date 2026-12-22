// The acts of the live run of a single (#177): a pick, a pick the page refuses, the add-on's late
// answer, a switch Showdown refuses and the Showdown tab's own choice (`closeAct`, which the
// double shares). Each scene a play meets goes to `ctx.seen`. scripts/gen5-live.ts plays them.
import type * as LiveBattle from './gen5-live-battle.ts'
import { coveredMiss } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import {
  closeAct,
  compared,
  type Ctx,
  checkParties,
  feed,
  input,
  met,
  picked,
  printShots,
  waitMenu,
} from './gen5-live-steps.ts'
import { miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** A pick in the game's menu: its choice goes to the simulator. */
async function pickAct(ctx: Ctx, act: Extract<LiveBattle.Act, { kind: 'pick' }>, name: string) {
  const got = await picked(ctx, act.menu, act.option.game, name)
  if (compared(ctx, name, got, act.option.choice))
    met(ctx, ctx.module.sceneOf(act.menu, act.option))
  ctx.run.send(act.option.choice)
}

/** A pick the page must refuse: its reason prints, the same menu opens again, and the act's pick
 * goes. */
async function refusedAct(
  ctx: Ctx,
  act: Extract<LiveBattle.Act, { kind: 'refused' }>,
  name: string,
) {
  const live = livePage(ctx.page)
  const count = (await live.choices()).length
  const first = await input(ctx, act.menu, act.first, `${name}-refused`)
  log(`${name}: refused first by ${first.by}`)
  await printShots(ctx, 'refused-reason')
  const rqid = ctx.run.game.live.p1.request?.rqid
  const again = (await live.choices()).length === count && (await waitMenu(ctx, rqid))
  await shot(ctx.page, ctx.frames, 'refused-menu-again')
  if (first.covered !== undefined) miss(ctx, coveredMiss(name, first.covered))
  else if (again) met(ctx, 'refused')
  else miss(ctx, `${name}: no refusal and no menu again`)
  await pickAct(ctx, { kind: 'pick', menu: act.menu, option: act.option }, name)
}

/** The add-on answers late: the page prints the late line and says it, and the other choice goes
 * to the simulator. */
async function lateAct(ctx: Ctx, act: Extract<LiveBattle.Act, { kind: 'late' }>, name: string) {
  const live = livePage(ctx.page)
  const got = await picked(ctx, act.menu, act.option.game, name)
  compared(ctx, name, got, act.option.choice)
  await live.answered(got?.press ?? 0, 'late')
  const status = await live.status()
  log(`${name}: answered late; the status line says "${status}"`)
  ctx.run.send(act.instead.choice)
  await feed(ctx)
  await printShots(ctx, 'too-late-line')
  if (status === 'Your Showdown tab chose first.') met(ctx, 'late')
  else miss(ctx, `${name}: the status line does not say the late line`)
}

/** A switch the game takes and Showdown refuses: Showdown's words print, and the menu opens again
 * for its new request. */
async function showdownAct(
  ctx: Ctx,
  act: Extract<LiveBattle.Act, { kind: 'showdown' }>,
  name: string,
) {
  const got = await picked(ctx, act.menu, act.option.game, name)
  compared(ctx, name, got, act.option.choice)
  const taken = ctx.run.send(act.option.choice)
  await feed(ctx)
  log(
    `${name}: Showdown ${taken ? 'took' : 'refused'} ${act.option.choice}: ${ctx.run.game.live.p1.error ?? ''}`,
  )
  await printShots(ctx, 'showdown-refusal')
  if (!taken && (await waitMenu(ctx, ctx.run.game.live.p1.request?.rqid))) met(ctx, 'showdown')
  else miss(ctx, `${name}: Showdown's refusal did not print and reopen the menu`)
}

/** Plays `act` once its menu stands and the parties are checked. */
async function acted(ctx: Ctx, act: LiveBattle.Act, name: string): Promise<void> {
  switch (act.kind) {
    case 'pick':
      return pickAct(ctx, act, name)
    case 'close':
      return closeAct(ctx, act, name)
    case 'refused':
      return refusedAct(ctx, act, name)
    case 'late':
      return lateAct(ctx, act, name)
    case 'showdown':
      return showdownAct(ctx, act, name)
  }
}

/** Plays `act`: the menu, the parties, its frames, then the act. */
export async function play(ctx: Ctx, act: LiveBattle.Act): Promise<void> {
  const name = `t${String(ctx.run.turn())}-${act.kind}${'menu' in act ? `-${act.menu}` : ''}`
  await feed(ctx)
  if (!(await waitMenu(ctx, ctx.run.game.live.p1.request?.rqid)))
    throw new Error(`${name}: no menu`)
  await checkParties(ctx, name)
  if ('menu' in act && act.menu !== 'turn') await shot(ctx.page, ctx.frames, `list-${name}`)
  if (ctx.menus === 3) await shot(ctx.page, ctx.frames, 'hp-box-numbers')
  await acted(ctx, act, name)
  await feed(ctx)
}
