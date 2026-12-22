// One act of the live run of the barred moves at a time (#226, `--bars`): the menu, the parties read
// there, the picks the game or Showdown must refuse and the pick that goes out. A scene is met by
// what the page recorded: a game's refusal when the page handed out no choice and its menu of the
// same request stood again, Showdown's when it refused the handed choice and the menu opened again,
// a pick when the page handed out its choice, and a line of a barred move when the turn's log holds
// it too. Frames of a turn's blocks show those lines and the Struggle. scripts/gen5-live.ts plays
// them.
import { FIGHT_KEYS } from '../src/gen5/live-grid.ts'
import type * as BarsBattle from './gen5-live-bars-battle.ts'
import { goesOut } from './gen5-live-conditions-verdict.ts'
import { pressKeys, waitFrames } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import {
  checkParties,
  compared,
  type Ctx,
  feed,
  gameRefused,
  met,
  type ModuleLike,
  picked,
  printShots,
  waitMenu,
} from './gen5-live-steps.ts'
import { choiceAfter, miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** What the run's plays read of the run and its module. */
export type BarsCtx = Ctx<BarsBattle.BarsRun, ModuleLike>

/** Frames between two frames of a turn's blocks, and how many at most. */
const TURN_EVERY = 45
const TURN_SHOTS = 40

/** A pick the game hands out and Showdown refuses: its words print and the menu opens again. */
async function showdownRefused(
  ctx: BarsCtx,
  refusal: BarsBattle.BarsAct['refusals'][number],
  name: string,
): Promise<void> {
  const got = await picked(ctx, 'turn', refusal.game, `${name}-showdown`)
  compared(ctx, name, got, refusal.choice)
  const taken = ctx.run.send(refusal.choice)
  await feed(ctx)
  log(
    `${name}: Showdown ${taken ? 'took' : 'refused'} ${refusal.choice}: ${ctx.run.game.live.p1.error ?? ''}`,
  )
  await printShots(ctx, `${refusal.scene}-showdown`)
  const again = await waitMenu(ctx, ctx.run.game.live.p1.request?.rqid)
  await shot(ctx.page, ctx.frames, `${refusal.scene}-menu-again`)
  if (!taken && again) met(ctx, refusal.scene)
  else miss(ctx, `${name}: ${refusal.scene}: Showdown's refusal did not print and reopen the menu`)
}

/** The pick the game makes by itself as FIGHT finds every move barred. */
async function struggled(ctx: BarsCtx) {
  const count = (await livePage(ctx.page).choices()).length
  ctx.keys += FIGHT_KEYS.length
  await pressKeys(ctx.page, FIGHT_KEYS)
  return choiceAfter(ctx.page, count)
}

/** The pick that goes out: the page must hand out its choice. */
async function pickedOut(ctx: BarsCtx, act: BarsBattle.BarsAct, name: string): Promise<boolean> {
  const rqid = ctx.run.game.live.p1.request?.rqid
  const got = act.struggle
    ? await struggled(ctx)
    : await picked(ctx, act.menu, act.option.game, name)
  const handed = got?.choice
  if (!goesOut(handed, act.option.choice, rqid)) {
    miss(
      ctx,
      `${name}: the page handed out ${handed ?? 'nothing'}; expected ${act.option.choice}|${String(rqid)}`,
    )
    return false
  }
  log(`${name}: the page hands out ${handed ?? ''} for ${act.picked}`)
  return true
}

/** Frames of the turn's blocks, until the next menu stands or the frames run out. */
async function turnShots(ctx: BarsCtx, name: string): Promise<void> {
  const live = livePage(ctx.page)
  const rqid = ctx.run.game.live.p1.request?.rqid
  for (let i = 1; i <= TURN_SHOTS; i += 1) {
    await waitFrames(ctx.page, TURN_EVERY)
    await shot(ctx.page, ctx.frames, `${name}-turn-${String(i).padStart(2, '0')}`)
    const now = await live.progress()
    if (now?.phase === 'stopped' || (now?.phase === 'menu' && now.rqid === rqid)) return
  }
}

/** Whether the turn that `turn` began holds `line`. */
const logged = (ctx: BarsCtx, turn: number, line: string) => {
  const { log } = ctx.run.game.live.p1
  return log.slice(log.indexOf(`|turn|${String(turn)}\n`)).includes(`${line}\n`)
}

/** The scenes of an act whose pick went out. */
function meet(ctx: BarsCtx, { scene, cant }: BarsBattle.BarsAct, turn: number): void {
  if (scene) met(ctx, scene)
  if (!cant) return
  if (logged(ctx, turn, cant.line)) met(ctx, cant.scene)
  else miss(ctx, `turn ${String(turn)}: the log lacks ${cant.line}`)
}

/** The picks of `act` that must be refused, by the game or by Showdown. */
async function refusals(ctx: BarsCtx, act: BarsBattle.BarsAct, name: string): Promise<void> {
  for (const refusal of act.refusals) {
    if (refusal.by === 'game') await gameRefused(ctx, refusal, name)
    else await showdownRefused(ctx, refusal, name)
  }
}

/** The act's name in the log and in its frames' files. */
const nameOf = ({ cant, scene, refusals }: BarsBattle.BarsAct, turn: number) =>
  `t${String(turn)}-${cant?.scene ?? scene ?? refusals[0]?.scene ?? 'pick'}`

/** Plays `act`: the menu, the parties, the picks to be refused, then the pick that goes out, with
 * the frames of its turn where it shows a line or a Struggle. */
export async function playBars(ctx: BarsCtx, act: BarsBattle.BarsAct): Promise<void> {
  const turn = ctx.run.turn()
  const name = nameOf(act, turn)
  await feed(ctx)
  if (!(await waitMenu(ctx, ctx.run.game.live.p1.request?.rqid)))
    throw new Error(`${name}: no menu`)
  await checkParties(ctx, name)
  await refusals(ctx, act, name)
  const out = await pickedOut(ctx, act, name)
  ctx.run.send(act.option.choice)
  await feed(ctx)
  if (out) meet(ctx, act, turn)
  if (act.cant || act.scene) await turnShots(ctx, name)
}
