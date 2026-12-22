// One act of the live run's player at a time (#177): the wait for the page's menu, the parties
// read there, the pick by keys or by touch, the choice the page hands out compared with the act's,
// and the scenes the page shows: a refused pick printed and the menu again, the late line, a menu
// the Showdown tab answered first, and Showdown's own refusal. scripts/gen5-live.ts plays them.
import type { Page } from '@playwright/test'

import type { LiveGame } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { PAGE_BACK_KEYS } from '../src/gen5/live-grid.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { Menu } from '../src/gen5/menu.ts'
import type * as LiveBattle from './gen5-live-battle.ts'
import { type GamePick, keysOf, tapsOf } from './gen5-live-keys.ts'
import { livePage, type Orders, partyCheck, shot } from './gen5-live-page.ts'
import {
  coveredMiss,
  type Input,
  pressKeys,
  recoverControls,
  stallWatch,
  tapPick,
  waitFrames,
} from './gen5-live-controls.ts'
import { hook } from './gen5-moment-follow.ts'
import { log } from './gen5-page.ts'

/** Frames from the page's word `menu` to the first key or tap: the game draws the menu a few
 * frames after its command. */
const MENU_FRAMES = 120
/** Frames the game may take to answer the last key or tap, and to show a printed line. */
const ANSWER_FRAMES = 900
const PRINT_SHOTS = [40, 60, 60, 80] as const
/** Frames after the page left a menu the Showdown tab answered: its close fails within 600. */
const CLOSE_FRAMES = 700
/** Wall time between two looks at the page's progress. */
const LOOK_MS = 250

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

export const miss = (ctx: BaseCtx, what: string) => {
  ctx.misses.push(what)
  log(`MISS ${what}`)
}

/** Wall time a menu may take to come after the last one: a turn's blocks take a few minutes. */
const MENU_WAIT_MS = 15 * 60_000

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
    await new Promise((r) => setTimeout(r, LOOK_MS))
  }
  await waitFrames(ctx.page, MENU_FRAMES)
  ctx.menus += 1
  return true
}

/** Both parties at the menu, read from main RAM and compared. */
export async function checkParties(ctx: BaseCtx, name: string): Promise<void> {
  const orders = ctx.run.orders(ctx.numbers)
  const { line, ok } = await partyCheck(ctx.page, ctx.numbers, orders, ctx.at)
  ctx.parties.checked += 1
  if (ok) ctx.parties.same += 1
  else miss(ctx, `${name} parties: ${line}`)
  log(`${name} parties: ${line}`)
}

/** Whether a pick goes by touch: the party lists always, a turn's menu one time in three. */
const byTouch = (ctx: BaseCtx, menu: Menu) => menu !== 'turn' || ctx.menus % 3 === 0

/** Picks `pick` in `menu` by keys or taps; `name` names the move screen's frame. */
export async function input(
  ctx: BaseCtx,
  menu: Menu,
  pick: GamePick,
  name: string,
): Promise<Input> {
  const opened = () => shot(ctx.page, ctx.frames, `moves-${name}`)
  if (byTouch(ctx, menu)) {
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

/** The page's next choice after `count`, within ANSWER_FRAMES; throws when the frames stand still
 * (stallWatch). */
export async function choiceAfter(ctx: BaseCtx, count: number) {
  const live = livePage(ctx.page)
  const watch = stallWatch(ctx.page)
  const start = await live.frames()
  for (;;) {
    const list = await live.choices()
    if (list.length > count) return list[count]
    const frame = await live.frames()
    if (frame > start + ANSWER_FRAMES) return undefined
    await watch.look(frame)
    await new Promise((r) => setTimeout(r, LOOK_MS))
  }
}

/** Picks `pick` and gives the page's choice; once more by keys after PAGE_BACK_KEYS when the first
 * input led nowhere, which counts as a miss. */
export async function picked(ctx: BaseCtx, menu: Menu, pick: GamePick, name: string) {
  const count = (await livePage(ctx.page).choices()).length
  const by = await input(ctx, menu, pick, name)
  log(`${name}: ${by.by}`)
  const first = by.covered === undefined ? await choiceAfter(ctx, count) : undefined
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
  return choiceAfter(ctx, count)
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

/** A pick in the game's menu: its choice goes to the simulator. */
async function pickAct(ctx: Ctx, act: Extract<LiveBattle.Act, { kind: 'pick' }>, name: string) {
  const got = await picked(ctx, act.menu, act.option.game, name)
  if (compared(ctx, name, got, act.option.choice))
    met(ctx, ctx.module.sceneOf(act.menu, act.option))
  ctx.run.send(act.option.choice)
}

/** Waits until the page left the menu of request `rqid`; false when it stopped or the deadline
 * passed. */
async function leftMenu(ctx: BaseCtx, rqid: number | undefined): Promise<boolean> {
  const live = livePage(ctx.page)
  const watch = stallWatch(ctx.page)
  for (;;) {
    const now = await live.progress()
    if (now?.phase === 'stopped' || Date.now() > ctx.deadline) return false
    if (now?.phase !== 'menu' || now.rqid !== rqid) return true
    await watch.look(await live.frames())
    await new Promise((r) => setTimeout(r, LOOK_MS))
  }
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
  if (!(await leftMenu(ctx, rqid))) {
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
