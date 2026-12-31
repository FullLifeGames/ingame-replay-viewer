// One act of the live run of the targets at a time (#230, `--targets`): the menu, the parties read
// there, a tap on RUN where the step has one, then the pick for both Pokémon as the
// double's run makes it, whose frames show the two target screens. At every menu it reads the
// Mew's move slots and the clients' copies of the Pokémon in front from main RAM (#272), and it
// films the rounds that open a foe's pop-up and reads it off the frames. scripts/gen5-live.ts plays
// them.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { inTheWay, showLower, tapPick, waitFrames } from './gen5-live-controls.ts'
import { pickAct } from './gen5-live-double-steps.ts'
import type { Tap } from './gen5-live-keys.ts'
import {
  clientMons,
  KEY_FRAMES,
  livePage,
  menuSlots,
  SCREEN_FRAMES,
  shot,
} from './gen5-live-page.ts'
import { popupFault } from './gen5-live-popup.ts'
import {
  type BaseCtx,
  checkParties,
  type Ctx,
  feed,
  met,
  type ModuleLike,
  waitMenu,
} from './gen5-live-steps.ts'
import type { PopupScene } from './gen5-live-targets-acts.ts'
import type * as TargetsBattle from './gen5-live-targets-battle.ts'
import { menuScenes, runFault } from './gen5-live-targets-verdict.ts'
import { film } from './gen5-live-transform-film.ts'
import { clientsMiss, movesMiss } from './gen5-live-transform-verdict.ts'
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

/** Taps RUN at the menu, frames the line that refuses it, and waits for the menu that the game opens
 * again by itself; no key is pressed, no choice may go out and the client may answer nothing
 * (`runFault`). The line stands for a while, so three frames look for it. */
export async function tapRun(ctx: BaseCtx, name: string): Promise<void> {
  const live = livePage(ctx.page)
  const count = (await live.choices()).length
  await showLower(ctx.page)
  const before = await frame(ctx, `${name}-run-before`)
  const { step } = await hook(ctx.page).runReport()
  ctx.taps += 1
  const tapped = await tapPick(ctx.page, [RUN])
  const said: (number | undefined)[] = []
  for (const look of [1, 2, 3]) {
    said.push(changed(before, await frame(ctx, `${name}-run-said-${String(look)}`)))
    await waitFrames(ctx.page, KEY_FRAMES)
  }
  await waitFrames(ctx.page, SCREEN_FRAMES)
  const after = await frame(ctx, `${name}-run-after`)
  const shares = said.filter((share) => share !== undefined)
  const seen = {
    inTheWay: tapped.covered === undefined ? undefined : inTheWay(tapped.covered),
    answered: (await hook(ctx.page).runReport()).step !== step,
    closed: shares.length === 0 ? undefined : Math.max(...shares),
    left: changed(before, after),
    handed: (await live.choices()).length - count,
  }
  log(`${name}: ${tapped.hits.join(', ')}; around RUN ${JSON.stringify({ ...seen, said })}`)
  const fault = runFault(seen)
  if (fault === undefined) met(ctx, 'runRefused')
  else miss(ctx, `${name}: runRefused: ${fault}`)
}

/** The Mew's move slots and the clients' copies at the open menu. */
async function checkMenu(ctx: TargetsCtx, name: string): Promise<void> {
  const at = ctx.run.menu(ctx.numbers)
  const moves = movesMiss(await menuSlots(ctx.page, ctx.numbers, at.front.monId), at.front.moves)
  const ids = at.clients.map(({ monId }) => monId)
  const copies = clientsMiss(await clientMons(ctx.page, ctx.numbers, ids), at.clients)
  if (moves === undefined) log(`${name} moves: as the request`)
  else miss(ctx, `${name} moves: ${moves}`)
  if (copies === undefined) log(`${name} copies: as the simulator`)
  else miss(ctx, `${name} copies: ${copies}`)
  const held = { moves: moves === undefined, copies: copies === undefined }
  for (const scene of menuScenes(at.clients, held)) met(ctx, scene)
}

/** Films the round that the pick started, up to the next menu, as `popup-<name>-<i>`, and reads
 * the foe's pop-up off the frames. */
export async function popupRound(ctx: BaseCtx, scene: PopupScene, name: string): Promise<void> {
  const shots = await film(ctx, `popup-${name}`, ctx.run.game.live.p1.request?.rqid)
  const files = shots
    .map((one) => join(ctx.frames, `${one}.png`))
    .filter((file) => existsSync(file))
  const fault = popupFault(files.map((file) => readFileSync(file)))
  if (fault === undefined) {
    log(`${name}: ${scene}: the pop-up holds its ability on ${String(files.length)} frames' film`)
    met(ctx, scene)
  } else miss(ctx, `${name}: ${scene}: ${fault}`)
}

/** Plays `act`: the menu, the parties, the moves and copies, a tap on RUN where the step has one,
 * then the pick and, where the step has a pop-up, the film of its round. */
export async function playTargets(ctx: TargetsCtx, act: TargetsBattle.TargetsAct): Promise<void> {
  const name = `t${String(ctx.run.turn())}`
  await feed(ctx)
  if (!(await waitMenu(ctx, ctx.run.game.live.p1.request?.rqid)))
    throw new Error(`${name}: no menu`)
  await checkParties(ctx, name)
  await checkMenu(ctx, name)
  if (act.tapRun) await tapRun(ctx, name)
  await pickAct(ctx, act, name)
  await feed(ctx)
  if (act.popup !== undefined) await popupRound(ctx, act.popup, name)
}
