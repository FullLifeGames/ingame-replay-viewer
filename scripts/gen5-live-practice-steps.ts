// The Gen 5 tab of the practice run (#178): the wait for each of the game's menus, both parties
// read there, the near player's pick by keys or by touch, and the choice the page hands out
// compared with the pick. The battle comes from the add-on's store, as the page gets it.
// scripts/gen5-live-practice.ts plays the menus, gen5-live-practice-scenes.ts the scenes.
import { join } from 'node:path'

import type { Page } from '@playwright/test'
import type { PRNG } from '@pkmn/sim'

import type { Tabs } from '../e2e/live-tabs.ts'
import type { LiveProgress } from '../src/gen5/hook.ts'
import { PAGE_BACK_KEYS } from '../src/gen5/live-grid.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { Menu } from '../src/gen5/menu.ts'
import type { ShowdownTab } from './gen5-live-practice-driver.ts'
import type * as Picks from './gen5-live-practice-picks.ts'
import { type GamePick, keysOf, tapsOf } from './gen5-live-keys.ts'
import {
  coveredMiss,
  type Input,
  pressKeys,
  recoverControls,
  stallWatch,
  tapPick,
  showLower,
} from './gen5-live-controls.ts'
import {
  byTouch,
  choiceAfter,
  LOOK_MS,
  MENU_WAIT_MS,
  miss,
  pause,
  readParties,
  settleMenu,
} from './gen5-live-waits.ts'
import { type GamePage, livePage, shot } from './gen5-live-page.ts'
import { doubleIn, doubleRetry } from './gen5-live-practice-double.ts'
import { hook } from './gen5-moment-follow.ts'
import { pageTouch, pressLine } from './gen5-live-practice-touch.ts'
import { log, logSave } from './gen5-page.ts'
import { logStorage } from './gen5-requests.ts'
import { KEPT_DATABASE } from '../src/web/kept-name.ts'

/** The page's width on a phone, for the frames of its lines. */
const PHONE = { width: 390, height: 844 }

/** What playing the game's menus needs, in a tab of its own or in a frame, and what it counts. */
export interface GameCtx {
  /** The add-on's store, which holds the battle. */
  readonly tabs: { readonly store: ReadonlyMap<string, unknown> }
  /** The Gen 5 page in live play. */
  readonly p: GamePage
  readonly room: string
  readonly module: typeof Picks
  readonly numbers: Bw2Numbers
  readonly frames: string
  readonly deadline: number
  readonly seen: Set<string>
  readonly misses: string[]
  readonly at: { server?: number }
  battle?: Picks.PracticeBattle
  menus: number
  keys: number
  taps: number
  parties: { checked: number; same: number }
  /** The next pick goes by touch (the crash scene, R48) or by keys, whatever the menu's turn; by
   * `byTouch` without one. A pick by touch takes it back. */
  touch?: boolean | undefined
  /** Called at each look for the next menu and at each menu it opens (the chance scenes). */
  watch?: { round(): Promise<void>; menu(open: OpenMenu): void }
}

/** What the practice run plays with and counts beside the game. */
export interface PracticeCtx extends GameCtx {
  readonly tabs: Tabs
  /** The Showdown tab; a scene that closes it opens another. */
  s: Page
  readonly p: Page
  /** The driver of the Showdown tab: the stand-in or Showdown's own client. */
  readonly showdown: ShowdownTab
  readonly prng: PRNG
  readonly played: Set<Picks.PracticeScene>
  /** The picks of the game that stand in Showdown's battle, counted in a short run. */
  stood?: number
  /** The page's sentence, once it stopped following the battle. */
  stopped?: string | undefined
}

/** An open menu of the game: the request it answers and its kind. */
export interface OpenMenu {
  readonly request: Picks.Request
  readonly rqid: number
  readonly menu: Menu
  readonly name: string
}

/** `promise`, or a rejection that names `what` once `ms` passed: a call into a page whose main
 * thread never answers must not hold the run. */
export async function within<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} took more than ${String(ms / 60_000)} min`))
    }, ms)
  })
  try {
    return await Promise.race([promise, late])
  } finally {
    clearTimeout(timer)
  }
}

/** The line for the Showdown tab on the Gen 5 page. */
export const linkLine = async (p: Pick<Page, 'locator'>) =>
  (await p.locator('#link').textContent()) ?? ''

/** The whole page's frame at a phone's width, then at the run's: both lines and the game. The
 * dump's picker is masked, since it shows the file's name. */
export async function pageShot(ctx: PracticeCtx, name: string): Promise<void> {
  const mask = [ctx.p.locator('#dump')]
  const size = ctx.p.viewportSize()
  await ctx.p.setViewportSize(PHONE)
  await ctx.p.screenshot({ path: join(ctx.frames, `${name}-390.png`), fullPage: true, mask })
  if (size !== null) await ctx.p.setViewportSize(size)
  await ctx.p.screenshot({
    path: join(ctx.frames, `${name}-${String(size?.width ?? 0)}.png`),
    fullPage: true,
    mask,
  })
}

/** The battle as the add-on's store holds it now; the run's battle follows it once it is ready
 * for its first menu. */
export function stored(ctx: GameCtx) {
  const messages = ctx.module.storedMessages(ctx.tabs.store)
  if (ctx.battle === undefined) {
    const ready = ctx.module.PracticeBattle.ready(messages, ctx.room)
    if (ready === undefined) return undefined
    ctx.battle = ready
  }
  return ctx.battle.update(messages)
}

/** The open menu of `request`, named by the turn, the menu and the request's ID. */
function openOf(ctx: GameCtx, request: Picks.Request, rqid: number): OpenMenu | undefined {
  const menu = ctx.module.menuOf(request)
  if (menu === undefined) return undefined
  const turn = ctx.battle?.turn() ?? 0
  return { request, rqid, menu, name: `t${String(turn)}-${menu}-r${String(rqid)}` }
}

/** Whether the page stands at the menu of the request `rqid`, and the run has not answered it. */
const standsAt = (now: LiveProgress | undefined, rqid: number, answered: number | undefined) =>
  now?.phase === 'menu' && now.rqid === rqid && rqid !== answered

/** The menu the page stands at, when it is the one the stored request opens and not that of the
 * request `answered`. */
async function menuNow(
  ctx: GameCtx,
  answered: number | undefined,
): Promise<OpenMenu | 'stopped' | 'ended' | undefined> {
  const now = await livePage(ctx.p).progress()
  if (now?.phase === 'stopped' || now?.phase === 'ended') return now.phase
  const request = stored(ctx)?.request
  if (request === undefined || !standsAt(now, request.rqid, answered)) return undefined
  return openOf(ctx, request, request.rqid)
}

/** The chance scenes' watch at a look, and at a menu that opened. */
const looked = (ctx: GameCtx) => ctx.watch?.round()
const opened = (ctx: GameCtx, open: OpenMenu) => ctx.watch?.menu(open)

/** The stall watch's look; none at a page that stopped, whose paused game it would play on. */
async function lookUnlessStopped(ctx: GameCtx, watch: ReturnType<typeof stallWatch>) {
  if ((await livePage(ctx.p).progress())?.phase === 'stopped') return
  await watch.look(await livePage(ctx.p).frames())
}

/** Waits for the game's next menu, then the frames it takes to draw; `end` once the battle ended.
 * A pick on Showdown's buttons leaves the menu of its request open until the turn comes, so the wait
 * passes over the one of `answered`. Throws when the page stopped, the menu took MENU_WAIT_MS or
 * past the deadline, or the frames stood still (stallWatch). */
export async function waitMenu(ctx: GameCtx, answered?: number): Promise<OpenMenu | 'end'> {
  const until = Math.min(ctx.deadline, Date.now() + MENU_WAIT_MS)
  const watch = stallWatch(ctx.p)
  for (;;) {
    await lookUnlessStopped(ctx, watch)
    await looked(ctx)
    const open = await menuNow(ctx, answered)
    // The page lets the battle go at its end, and the store empties: the page's word counts too.
    if (open === 'ended' || ctx.battle?.ended() === true) return 'end'
    if (open !== undefined && open !== 'stopped') {
      await settleMenu(ctx.p, ctx)
      opened(ctx, open)
      return open
    }
    if (open === 'stopped' || Date.now() > until) {
      const { status, step, failed } = await hook(ctx.p).runReport()
      const progress = JSON.stringify(await livePage(ctx.p).progress())
      await shot(ctx.p, ctx.frames, `no-menu-${String(ctx.menus)}`)
      throw new Error(`no menu: ${progress}; the run ${status} at ${String(step)} ${failed ?? ''}`)
    }
    await pause(LOOK_MS)
  }
}

/** Both parties at the menu, read from main RAM and compared, once the battle is known. */
export async function checkParties(ctx: GameCtx, name: string): Promise<void> {
  const { battle } = ctx
  if (battle !== undefined) await readParties(ctx.p, ctx, (numbers) => battle.orders(numbers), name)
}

/** Taps `pick` in `menu`; gives the taps' targets and what the canvas got of them. */
async function tapIn(ctx: GameCtx, menu: Menu, pick: GamePick): Promise<Input> {
  ctx.touch = undefined
  const taps = tapsOf(menu, pick)
  ctx.taps += taps.length
  const before = await pageTouch(ctx.p)
  const { hits, covered } = await tapPick(ctx.p, taps)
  const line = pressLine(before, await pageTouch(ctx.p), taps.length)
  return { by: `taps ${hits.join(', ')}; ${line}`, covered }
}

/** Picks `option` in the open menu by keys or taps, with the game's lower screen in view: a
 * double's presses for both Pokémon, or a single's pick. */
async function input(ctx: GameCtx, open: OpenMenu, option: Picks.Option): Promise<Input> {
  const { menu } = open
  const pick = option.game
  await showLower(ctx.p)
  if (option.double !== undefined) return doubleIn(ctx, open, option.double)
  if (ctx.touch ?? byTouch(ctx.menus, menu)) return tapIn(ctx, menu, pick)
  const keys = keysOf(pick)
  ctx.keys += keys.length
  await pressKeys(ctx.p, keys)
  return { by: `keys ${keys.join(' ')}` }
}

/** Picks `option` by taps once more: a double's presses go by touch, and a single's party list
 * always does. */
async function inputByTouch(ctx: GameCtx, open: OpenMenu, option: Picks.Option) {
  ctx.touch = true
  return input(ctx, open, option)
}

/** The keys back to the first screen and the keys of the pick once more, after an input that
 * led nowhere. */
const retryOf = ({ menu }: OpenMenu, { game, double }: Picks.Option) =>
  double === undefined ? { back: PAGE_BACK_KEYS, keys: keysOf(game) } : doubleRetry(menu, double)

/** Picks `option` in the open menu and compares the page's choice with it; once more by keys
 * after PAGE_BACK_KEYS when the first input led nowhere, which counts as a miss. When the keys give
 * no choice either, the game stands somewhere the run does not know: it stops with the reason,
 * since asking the same menu again would only repeat it. EmulatorJS's own controls are closed
 * before each input (gen5-live-controls.ts). */
export async function pickIn(ctx: GameCtx, open: OpenMenu, option: Picks.Option) {
  const count = (await livePage(ctx.p).choices()).length
  const wanted = `${option.choice}|${String(open.rqid)}`
  await recoverControls(ctx.p, open.name)
  const first = await input(ctx, open, option)
  const by = first.by
  const left = Math.round((ctx.deadline - Date.now()) / 60_000)
  log(`${open.name}: ${option.choice} by ${by} (${String(left)} min left)`)
  let got = first.covered === undefined ? await choiceAfter(ctx.p, count) : undefined
  if (got === undefined) {
    miss(
      ctx,
      first.covered === undefined
        ? `${open.name}: no choice after the ${by}; keys once more`
        : coveredMiss(open.name, first.covered),
    )
    await recoverControls(ctx.p, `${open.name}, keys once more`)
    const retry = retryOf(open, option)
    await pressKeys(ctx.p, retry.back)
    // Again by the other input: a party list always by taps (a key chain from an open page
    // starts from an unknown place), a double's turn menu by the one it did not use.
    if (option.double !== undefined) {
      await doubleIn(ctx, open, option.double, open.menu !== 'turn' || by.startsWith('keys'))
    } else if (open.menu === 'turn') await pressKeys(ctx.p, retry.keys)
    else await inputByTouch(ctx, open, option)
    got = await choiceAfter(ctx.p, count)
  }
  if (got === undefined)
    throw new Error(`${open.name}: the game took no choice by taps nor by keys; expected ${wanted}`)
  if (got.choice === wanted) ctx.seen.add(option.game.kind)
  else miss(ctx, `${open.name}: the page handed out ${got.choice}; expected ${wanted}`)
  return got
}

/** How long a look at the page after a fault, or at its storage, may take. */
const LOOK_LIMIT_MS = 60_000

/** What the page shows when the battle failed, within LOOK_LIMIT_MS each. */
export async function fault(ctx: PracticeCtx, error: unknown): Promise<void> {
  miss(ctx, (error as Error).message)
  const report = async () => {
    log(`at the fault: ${JSON.stringify(await livePage(ctx.p).progress())}`)
    log(`at the fault: ${JSON.stringify(await hook(ctx.p).runReport())}`)
  }
  await within(report(), LOOK_LIMIT_MS, 'the report').catch((late: unknown) => {
    log(String(late))
  })
  await within(pageShot(ctx, 'fault'), LOOK_LIMIT_MS, 'the fault frame').catch(() => undefined)
}

/** The save and the storage at the end, within LOOK_LIMIT_MS. The one database that may stay is the
 * one of the battle room's game file (#247); this run plays in a tab of its own, which writes none. */
export async function saveAndStorage(ctx: PracticeCtx): Promise<void> {
  const check = async () => {
    await logSave(ctx.p, 'at the end')
    return logStorage(ctx.p, [KEPT_DATABASE])
  }
  const clean = await within(check(), LOOK_LIMIT_MS, 'the storage check').catch(() => false)
  if (!clean) miss(ctx, 'IndexedDB holds more than may stay, or the page did not answer')
}
