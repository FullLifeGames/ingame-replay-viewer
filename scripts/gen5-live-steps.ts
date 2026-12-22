// What the plays of a live run against the simulator share (#177): the run's context, the messages
// handed to the page, the wait for the menu of a request, the pick by keys or by touch, the choice
// the page hands out compared with the act's, the frames of a printed line, the pick the game must
// refuse and the menu the Showdown tab answered first. The single's acts (gen5-live-single-acts.ts), the double's and the
// conditions' (gen5-live-double-steps.ts, gen5-live-conditions-steps.ts) build on it.
import type { Page } from '@playwright/test'

import type { LiveGame } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { PAGE_BACK_KEYS } from '../src/gen5/live-grid.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { Menu } from '../src/gen5/menu.ts'
import type * as LiveBattle from './gen5-live-battle.ts'
import { refusalMet } from './gen5-live-conditions-verdict.ts'
import { type GamePick, keysOf, tapsOf } from './gen5-live-keys.ts'
import { livePage, type Orders, shot } from './gen5-live-page.ts'
import {
  coveredMiss,
  type Input,
  pressKeys,
  recoverControls,
  stallWatch,
  tapPick,
  waitFrames,
} from './gen5-live-controls.ts'
import {
  byTouch,
  choiceAfter,
  leftMenu,
  LOOK_MS,
  MENU_WAIT_MS,
  miss,
  pause,
  readParties,
  settleMenu,
} from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { log } from './gen5-page.ts'

const PRINT_SHOTS = [40, 60, 60, 80] as const
/** Frames after the page left a menu the Showdown tab answered: its close fails within 600. */
const CLOSE_FRAMES = 700
/** What a run's plays read of its simulated battle: the single's `LiveRun` and the double's
 * `DoubleRun` (#199) both serve. */
export interface RunLike<Act = unknown> {
  readonly game: LiveGame
  turn(): number
  next(): Act | undefined
  send(choice: string): boolean
  orders(numbers: ReplayNumbers): Orders
  endScenes(numbers: ReplayNumbers): void
  /** The scenes the whole log shows, which the plays cannot see one by one. */
  shown(): readonly string[]
  doctored(): string
}

/** The battle's room and the scenes its run must show. */
export interface ModuleLike {
  readonly LIVE_ROOM: string
  readonly SCENES: readonly string[]
}

/** What the single's plays read of its module: the room, the scenes and the scene of a pick. */
export type SingleModule = ModuleLike & Pick<typeof LiveBattle, 'sceneOf'>

/** What the run plays with and counts. */
export interface Ctx<R extends RunLike = LiveBattle.LiveRun, M extends ModuleLike = SingleModule> {
  readonly page: Page
  readonly module: M
  readonly run: R
  readonly numbers: Bw2Numbers
  readonly frames: string
  readonly deadline: number
  readonly seen: Set<string>
  readonly misses: string[]
  readonly at: { server?: number }
  fed: number
  menus: number
  keys: number
  taps: number
  parties: { checked: number; same: number }
}

/** What the plays that serve both runs need of the run's context. */
export type BaseCtx = Ctx<RunLike, ModuleLike>

/** Hands the page every message of the near player it has not had yet. */
export async function feed(ctx: BaseCtx): Promise<void> {
  const live = livePage(ctx.page)
  const texts = ctx.run.game.messages.p1.slice(ctx.fed)
  for (const text of texts) await live.receive(ctx.module.LIVE_ROOM, text)
  ctx.fed += texts.length
}

/** Waits until the page stands at the menu of request `rqid`, then the frames the game takes to
 * draw it; false when the page stopped, the menu took MENU_WAIT_MS or the deadline passed. */
export async function waitMenu(ctx: BaseCtx, rqid: number | undefined): Promise<boolean> {
  const live = livePage(ctx.page)
  const watch = stallWatch(ctx.page)
  const until = Math.min(ctx.deadline, Date.now() + MENU_WAIT_MS)
  for (;;) {
    const now = await live.progress()
    if (now?.phase === 'menu' && now.rqid === rqid) break
    if (now?.phase === 'stopped' || Date.now() > until) {
      const { status, step, failed } = await hook(ctx.page).runReport()
      const run = `the page's run ${status} at step ${String(step)}${failed ? `: ${failed}` : ''}`
      miss(ctx, `menu of request ${String(rqid)}: ${JSON.stringify(now)}; ${run}`)
      await shot(ctx.page, ctx.frames, `no-menu-${String(rqid)}`)
      return false
    }
    await watch.look(await live.frames())
    await pause(LOOK_MS)
  }
  await settleMenu(ctx.page, ctx)
  return true
}

/** Both parties at the menu, read from main RAM and compared. */
export const checkParties = (ctx: BaseCtx, name: string) =>
  readParties(ctx.page, ctx, (numbers) => ctx.run.orders(numbers), name)

/** Picks `pick` in `menu` by keys or taps; `name` names the move screen's frame. */
export async function input(
  ctx: BaseCtx,
  menu: Menu,
  pick: GamePick,
  name: string,
): Promise<Input> {
  const opened = () => shot(ctx.page, ctx.frames, `moves-${name}`)
  if (byTouch(ctx.menus, menu)) {
    const taps = tapsOf(menu, pick)
    ctx.taps += taps.length
    const { hits, covered } = await tapPick(ctx.page, taps, opened)
    return { by: `taps ${hits.join(', ')}`, covered }
  }
  const keys = keysOf(pick)
  ctx.keys += keys.length
  await pressKeys(ctx.page, keys, opened)
  return { by: `keys ${keys.join(' ')}` }
}

/** Picks `pick` and gives the page's choice; once more by keys after PAGE_BACK_KEYS when the first
 * input led nowhere, which counts as a miss. */
export async function picked(ctx: BaseCtx, menu: Menu, pick: GamePick, name: string) {
  const count = (await livePage(ctx.page).choices()).length
  const by = await input(ctx, menu, pick, name)
  log(`${name}: ${by.by}`)
  const first = by.covered === undefined ? await choiceAfter(ctx.page, count) : undefined
  if (first) return first
  miss(
    ctx,
    by.covered === undefined
      ? `${name}: no choice after the input; keys once more`
      : coveredMiss(name, by.covered),
  )
  await recoverControls(ctx.page, `${name}, keys once more`)
  await pressKeys(ctx.page, PAGE_BACK_KEYS)
  // A party list asks again by taps: a key chain from an open page starts from an unknown place.
  if (menu === 'turn') await pressKeys(ctx.page, keysOf(pick))
  else await input(ctx, menu, pick, `${name}-again`)
  return choiceAfter(ctx.page, count)
}

/** Frames of the game's text box while a line of ours or Showdown's prints. */
export async function printShots(ctx: BaseCtx, name: string): Promise<void> {
  for (const [i, frames] of PRINT_SHOTS.entries()) {
    await waitFrames(ctx.page, frames)
    await shot(ctx.page, ctx.frames, `${name}-${String(i + 1)}`)
  }
}

/** The choice the page handed out against the act's, by its words and its request ID. */
export function compared(
  ctx: BaseCtx,
  name: string,
  got: { choice: string } | undefined,
  want: string,
) {
  const rqid = ctx.run.game.live.p1.request?.rqid
  const expected = `${want}|${String(rqid)}`
  if (got?.choice === expected) {
    log(`${name}: the page hands out ${got.choice}, as picked`)
    return true
  }
  miss(ctx, `${name}: the page handed out ${got?.choice ?? 'nothing'}; expected ${expected}`)
  return false
}

/** The scene a pick shows once the page handed out its choice. */
export const met = (ctx: BaseCtx, scene: string) => ctx.seen.add(scene)

/** A pick the game must refuse: pressed, the refusal's line printed, then the menu of the same
 * request must stand again with no choice handed out (`refusalMet`). The keys go back to the first
 * screen. */
export async function gameRefused(
  ctx: BaseCtx,
  { game, scene }: { readonly game: GamePick; readonly scene: string },
  name: string,
): Promise<void> {
  const live = livePage(ctx.page)
  const rqid = ctx.run.game.live.p1.request?.rqid
  const before = (await live.choices()).length
  const first = await input(ctx, 'turn', game, `${name}-refused`)
  log(`${name}: ${scene} refused first by ${first.by}`)
  await printShots(ctx, `${scene}-refusal`)
  const after = (await live.choices()).length
  const menuAgain = after === before && (await waitMenu(ctx, rqid))
  await shot(ctx.page, ctx.frames, `${scene}-menu-again`)
  if (first.covered !== undefined) miss(ctx, coveredMiss(name, first.covered))
  else if (refusalMet({ before, after, menuAgain })) met(ctx, scene)
  else
    miss(
      ctx,
      `${name}: ${scene}: ${String(after - before)} choices handed out, menu again ${String(menuAgain)}`,
    )
  await pressKeys(ctx.page, PAGE_BACK_KEYS)
}

/** The Showdown tab chooses while the menu stands open; the page closes it and hands out
 * nothing. */
export async function closeAct(
  ctx: BaseCtx,
  act: { readonly option: { readonly choice: string } },
  name: string,
) {
  const live = livePage(ctx.page)
  const count = (await live.choices()).length
  const rqid = ctx.run.game.live.p1.request?.rqid
  ctx.run.send(act.option.choice)
  await feed(ctx)
  if (!(await leftMenu(ctx.page, ctx.deadline, rqid))) {
    miss(ctx, `${name}: the menu did not close`)
    return
  }
  await waitFrames(ctx.page, CLOSE_FRAMES)
  const stopped = (await live.progress())?.phase === 'stopped'
  const handed = (await live.choices()).length - count
  const scene = ctx.seen.has('firstClose') ? 'close' : 'firstClose'
  if (handed === 0 && !stopped) met(ctx, scene)
  else miss(ctx, `${name}: the close ${stopped ? 'stopped the page' : 'handed out a choice'}`)
  log(`${name}: the Showdown tab chose ${act.option.choice}; the page closed its menu (${scene})`)
}
