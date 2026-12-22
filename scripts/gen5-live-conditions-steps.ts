// One act of the live run of the condition counts at a time (#202, `--conditions`): the menu, the
// parties read there, the pick the game must refuse and the pick that goes out. A scene is met by
// what the page recorded (gen5-live-conditions-verdict.ts): a refusal when the page handed out no
// choice and its menu of the same request stood again, a pick when the page handed out its choice.
// scripts/gen5-live.ts plays them.
import type * as ConditionsBattle from './gen5-live-conditions-battle.ts'
import { goesOut } from './gen5-live-conditions-verdict.ts'
import {
  checkParties,
  type Ctx,
  feed,
  gameRefused,
  met,
  type ModuleLike,
  picked,
  waitMenu,
} from './gen5-live-steps.ts'
import { miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** What the run's plays read of the run and its module. */
export type ConditionsCtx = Ctx<ConditionsBattle.ConditionsRun, ModuleLike>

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
  if (act.refuse) await gameRefused(ctx, act.refuse, name)
  await pickedOut(ctx, act, name, rqid)
  ctx.run.send(act.option.choice)
  await feed(ctx)
}
