// One act of the live run of the condition counts at a time (#202, `--conditions`): the menu, the
// parties read there, the pick the game must refuse and the pick that goes out. A scene is met by
// what the page recorded (gen5-live-conditions-verdict.ts): a refusal when the page handed out no
// choice and its menu of the same request stood again, a pick when the page handed out its choice.
// scripts/gen5-live.ts plays them.
import { PAGE_BACK_KEYS } from '../src/gen5/live-grid.ts'
import type * as ConditionsBattle from './gen5-live-conditions-battle.ts'
import { goesOut, refusalMet } from './gen5-live-conditions-verdict.ts'
import { coveredMiss, pressKeys } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import {
  checkParties,
  type Ctx,
  feed,
  input,
  met,
  type ModuleLike,
  picked,
  printShots,
  waitMenu,
} from './gen5-live-steps.ts'
import { miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** What the run's plays read of the run and its module. */
export type ConditionsCtx = Ctx<ConditionsBattle.ConditionsRun, ModuleLike>

/** The pick the game must refuse: pressed, the refusal's line printed, then the menu of the same
 * request must stand again with no choice handed out. The keys go back to the first screen. */
async function refused(
  ctx: ConditionsCtx,
  refuse: NonNullable<ConditionsBattle.ConditionsAct['refuse']>,
  name: string,
): Promise<void> {
  const live = livePage(ctx.page)
  const rqid = ctx.run.game.live.p1.request?.rqid
  const before = (await live.choices()).length
  const first = await input(ctx, 'turn', refuse.game, `${name}-refused`)
  log(`${name}: ${refuse.scene} refused first by ${first.by}`)
  await printShots(ctx, `${refuse.scene}-refusal`)
  const after = (await live.choices()).length
  const menuAgain = after === before && (await waitMenu(ctx, rqid))
  await shot(ctx.page, ctx.frames, `${refuse.scene}-menu-again`)
  if (first.covered !== undefined) miss(ctx, coveredMiss(name, first.covered))
  else if (refusalMet({ before, after, menuAgain })) met(ctx, refuse.scene)
  else
    miss(
      ctx,
      `${name}: ${refuse.scene}: ${String(after - before)} choices handed out, menu again ${String(menuAgain)}`,
    )
  await pressKeys(ctx.page, PAGE_BACK_KEYS)
}

/** The pick that goes out: the page must hand out its choice, which shows the act's scene. */
async function pickedOut(
  ctx: ConditionsCtx,
  act: ConditionsBattle.ConditionsAct,
  name: string,
  rqid: number | undefined,
): Promise<void> {
  const got = await picked(ctx, act.menu, act.option.game, name)
  const handed = got?.choice
  if (!goesOut(handed, act.option.choice, rqid)) {
    miss(
      ctx,
      `${name}: the page handed out ${handed ?? 'nothing'}; expected ${act.option.choice}|${String(rqid)}`,
    )
    return
  }
  log(`${name}: the page hands out ${handed ?? ''}, as picked`)
  if (act.scene) met(ctx, act.scene)
}

/** Plays `act`: the menu, the parties, the pick the game must refuse, then the pick that goes out
 * and the scene its going out shows. */
export async function playConditions(
  ctx: ConditionsCtx,
  act: ConditionsBattle.ConditionsAct,
): Promise<void> {
  const name = `t${String(ctx.run.turn())}-${act.scene ?? act.refuse?.scene ?? 'pick'}`
  await feed(ctx)
  const rqid = ctx.run.game.live.p1.request?.rqid
  if (!(await waitMenu(ctx, rqid))) throw new Error(`${name}: no menu`)
  await checkParties(ctx, name)
  if (act.refuse) await refused(ctx, act.refuse, name)
  await pickedOut(ctx, act, name, rqid)
  ctx.run.send(act.option.choice)
  await feed(ctx)
}
