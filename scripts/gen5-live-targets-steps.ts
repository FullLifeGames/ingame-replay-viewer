// One act of the live run of the targets at a time (#230, `--targets`): the menu, the parties read
// there, the question behind RUN where the step asks it, then the pick for both Pokémon as the
// double's run makes it, whose frames show the two target screens. scripts/gen5-live.ts plays them.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { inTheWay, pressKeys, showLower, tapPick, waitFrames } from './gen5-live-controls.ts'
import { pickAct } from './gen5-live-double-steps.ts'
import type { Tap } from './gen5-live-keys.ts'
import { livePage, SCREEN_FRAMES, shot } from './gen5-live-page.ts'
import {
  type BaseCtx,
  checkParties,
  type Ctx,
  feed,
  met,
  type ModuleLike,
  waitMenu,
} from './gen5-live-steps.ts'
import type * as TargetsBattle from './gen5-live-targets-battle.ts'
import { runFault } from './gen5-live-targets-verdict.ts'
import { miss } from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { log } from './gen5-page.ts'
import { changedBelow } from './png-colours.ts'

/** What the run's plays read of the run and its module. */
export type TargetsCtx = Ctx<TargetsBattle.TargetsRun, ModuleLike>

/** RUN on the lower screen, at the foot of a turn's first screen. */
const RUN: Tap = { name: 'RUN', x: 0.5, y: 0.93 }

/** A frame saved as `name`; undefined where the core wrote none. */
async function frame(ctx: BaseCtx, name: string): Promise<Buffer | undefined> {
  await shot(ctx.page, ctx.frames, name)
  const file = join(ctx.frames, `${name}.png`)
  return existsSync(file) ? readFileSync(file) : undefined
}

const changed = (from: Buffer | undefined, to: Buffer | undefined) =>
  from === undefined || to === undefined ? undefined : changedBelow(from, to)

/** Taps RUN at the menu, frames the question it opens and declines it with B; the menu must stand
 * again, with no choice handed out and no answer of the client's (`runFault`). */
export async function askRun(ctx: BaseCtx, name: string): Promise<void> {
  const live = livePage(ctx.page)
  const count = (await live.choices()).length
  await showLower(ctx.page)
  const before = await frame(ctx, `${name}-run-before`)
  const { step } = await hook(ctx.page).runReport()
  ctx.taps += 1
  const tapped = await tapPick(ctx.page, [RUN])
  await waitFrames(ctx.page, SCREEN_FRAMES)
  const open = await frame(ctx, `${name}-run-question`)
  const answered = (await hook(ctx.page).runReport()).step !== step
  await pressKeys(ctx.page, ['B'])
  await waitFrames(ctx.page, SCREEN_FRAMES)
  const after = await frame(ctx, `${name}-run-declined`)
  const seen = {
    inTheWay: tapped.covered === undefined ? undefined : inTheWay(tapped.covered),
    answered,
    opened: changed(before, open),
    left: changed(before, after),
    handed: (await live.choices()).length - count,
  }
  log(`${name}: ${tapped.hits.join(', ')}; around RUN ${JSON.stringify(seen)}`)
  const fault = runFault(seen)
  if (fault === undefined) met(ctx, 'runQuestion')
  else miss(ctx, `${name}: runQuestion: ${fault}`)
}

/** Plays `act`: the menu, the parties, the question behind RUN where asked, then the pick. */
export async function playTargets(ctx: TargetsCtx, act: TargetsBattle.TargetsAct): Promise<void> {
  const name = `t${String(ctx.run.turn())}`
  await feed(ctx)
  if (!(await waitMenu(ctx, ctx.run.game.live.p1.request?.rqid)))
    throw new Error(`${name}: no menu`)
  await checkParties(ctx, name)
  if (act.askRun) await askRun(ctx, name)
  await pickAct(ctx, act, name)
  await feed(ctx)
}
