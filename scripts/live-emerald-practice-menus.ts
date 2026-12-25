// The Emerald tab of the run through the add-on (scripts/live-emerald-practice.ts, #194): the wait
// for each menu under the watch (live-emerald-practice-watch.ts), the request it stands for from the
// add-on's store, the near side's act by the page's keys, and what must follow: the page hands out
// the act's choice, or opens the menu again for an act with no answer. A difference ends the run by
// name. The first picture of each kind of menu goes to the run's folder, out of the tracked tree
// (ADR 0002).
import { join } from 'node:path'

import type { Page } from '@playwright/test'
import type { Protocol } from '@pkmn/protocol'

import { look, type PageLook, playFrames, pressMenu } from '../e2e/live-emerald-keys.ts'
import type { Tabs } from '../e2e/live-tabs.ts'
import { within } from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import type * as Picks from './live-emerald-practice-picks.ts'
import { isPicked, type Scene } from './live-emerald-practice-verdict.ts'
import type { EmeraldWatch, PageMenu } from './live-emerald-practice-watch.ts'
import type { TurnTimes } from './live-turn-times.ts'
import { gimmickOf, KEY_TIMING, type MenuKeys } from './wasm-run-choose-keys.ts'

export const LOOK_MS = 250
/** How long the browser may take for one answer. */
export const ANSWER_MS = 60_000
/** Frames: the page's choice after a menu's last key, and the menu again after its printed line. */
const CHOICE_FRAMES = 600
const REOPEN_FRAMES = 1_800
/** Frames after the last key at which the printed line of a pick with no answer stands. */
const LINE_FRAMES = 25
/** Frames after a gimmick's pick at which the run keeps pictures. */
const GIMMICK_FRAMES = [300, 300, 300] as const

/** What a double's run picks with. */
export interface DoubleRun {
  readonly act: (request: Protocol.Request, log: string) => Picks.DoubleAct
  /** The members that Team Preview brings, where the format brings part of the team. */
  readonly brought: number | undefined
}

/** What the run plays with and counts. */
export interface RunCtx {
  readonly p: Page
  readonly tabs: Tabs
  readonly picks: typeof Picks
  readonly act: (request: Protocol.Request) => Picks.RunAct
  /** A double's picks, in place of `act`: a menu for each Pokémon (#251). */
  readonly double?: DoubleRun | undefined
  readonly times: TurnTimes
  readonly frames: string
  /** The run ends by name past this moment. */
  readonly deadline: number
  readonly watch: EmeraldWatch
  readonly seen: Map<Scene, number>
  readonly shots: Set<string>
  menus: number
  turn: number
  /** The refusals of Showdown's that the battle's messages held at the last look. */
  refusals: number
}

export const note = ({ seen }: RunCtx, scene: Scene) => {
  seen.set(scene, (seen.get(scene) ?? 0) + 1)
}

/** One look at the page; a page whose thread never answers ends the run. */
export const lookAt = (p: Page): Promise<PageLook> =>
  within(look(p), ANSWER_MS, 'a look at the page')

/** The page as it stands, its dump's field masked; each name once. */
export async function shotOnce(ctx: RunCtx, name: string): Promise<void> {
  if (ctx.shots.has(name)) return
  ctx.shots.add(name)
  const mask = [ctx.p.locator('#dump')]
  await ctx.p.screenshot({ path: join(ctx.frames, `${name}.png`), fullPage: true, mask })
}

/** Waits for the game's next menu, or the battle's end. */
export async function nextMenu(ctx: RunCtx): Promise<PageMenu | 'ended'> {
  for (;;) {
    const found = ctx.watch.look(await lookAt(ctx.p), Date.now())
    if (found !== undefined) return found
    if (Date.now() > ctx.deadline) throw new Error('the deadline passed between two menus')
    await pause(LOOK_MS)
  }
}

/** The stored battle's open request and its log, once that request is the one of `rqid`. */
export async function requestOf(ctx: RunCtx, rqid: number) {
  const { picks, tabs } = ctx
  const until = Date.now() + ANSWER_MS
  for (;;) {
    const { request, log: lines, turn, refusals } = picks.storedIn(tabs.store)
    if (request?.rqid === rqid) {
      ctx.turn = turn
      noteRefusals(ctx, refusals)
      ctx.times.menu(turn, Date.now())
      return { request, log: lines }
    }
    if (Date.now() > until) {
      throw new Error(
        `the menu stands for request ${String(rqid)}, the store holds ${String(request?.rqid)}`,
      )
    }
    await pause(LOOK_MS)
  }
}

/** Counts each refusal of Showdown's since the last menu. */
function noteRefusals(ctx: RunCtx, refused: readonly string[]): void {
  for (const text of refused.slice(ctx.refusals)) {
    note(ctx, 'refused')
    log(`Showdown refused a pick: ${text.trim()}`)
  }
  ctx.refusals = refused.length
}

/** Looks at the page until `found` gives something; `what` names it when `frames` pass without. */
async function untilFound<T>(
  { p }: RunCtx,
  frames: number,
  what: string,
  found: (now: PageLook) => T | undefined,
): Promise<T> {
  let first: number | undefined
  for (;;) {
    const now = await lookAt(p)
    const got = found(now)
    if (got !== undefined) return got
    const { status, progress } = now
    if (status?.failure !== undefined) throw new Error(`the game failed: ${status.failure}`)
    const frame = status?.frame ?? 0
    first ??= frame
    if (frame - first > frames) {
      throw new Error(
        `${what} after ${String(frames)} frames; the page ${JSON.stringify(progress)}`,
      )
    }
    await pause(LOOK_MS)
  }
}

/** The page hands out the act's choice, and that one alone. */
export async function handedOut(ctx: RunCtx, before: number, wanted: string): Promise<void> {
  const got = await untilFound(ctx, CHOICE_FRAMES, `no choice, expected ${wanted}`, ({ choices }) =>
    choices.at(before),
  )
  if (got.choice === wanted) return
  throw new Error(`the page handed out ${got.choice}, the keys picked ${wanted}`)
}

/** A further menu opens for the same request, with no choice handed out: the other Pokémon's in a
 * double, or one after a pick with no answer. */
export async function menuAgain(
  ctx: RunCtx,
  before: number,
  { number, rqid }: PageMenu,
): Promise<void> {
  const now = await untilFound(ctx, REOPEN_FRAMES, 'no menu again', (each) =>
    each.progress.phase === 'menu' && (each.progress.menu ?? 0) > number ? each : undefined,
  )
  if (now.progress.rqid !== rqid || now.choices.length !== before) {
    throw new Error(`no menu for the same request: the page at ${JSON.stringify(now.progress)}`)
  }
}

/** The game prints why the pick has no answer, and opens a menu for the same request again. */
export async function opensAgain(
  ctx: RunCtx,
  before: number,
  menu: PageMenu,
  kind: string,
): Promise<void> {
  await playFrames(ctx.p, LINE_FRAMES)
  await shotOnce(ctx, `${kind}-line`)
  await menuAgain(ctx, before, menu)
}

/** The name of the pictures of a menu whose keys switch a gimmick on. */
export function gimmickLabel(keys: MenuKeys): string | undefined {
  const gimmick = gimmickOf(keys)
  return gimmick === 'terastallize' ? 'tera' : gimmick
}

/** Counts the gimmick that the keys switched on, and keeps pictures of its turn. */
export async function gimmickShots(ctx: RunCtx, keys: MenuKeys): Promise<void> {
  const label = gimmickLabel(keys)
  if (label === undefined) return
  if (label === 'tera' || isPicked(label)) note(ctx, label)
  for (const [at, frames] of GIMMICK_FRAMES.entries()) {
    await playFrames(ctx.p, frames)
    await shotOnce(ctx, `${label}-${String(at + 1)}`)
  }
}

/** Plays the open menu: the act by keys, and what follows from it. */
export async function playMenu(ctx: RunCtx, menu: PageMenu): Promise<void> {
  const { request } = await requestOf(ctx, menu.rqid)
  const { kind, keys, choice } = ctx.act(request)
  ctx.menus += 1
  const before = (await lookAt(ctx.p)).choices.length
  const name = `turn ${String(ctx.turn)}, menu ${String(menu.number)}: ${kind}`
  await playFrames(ctx.p, KEY_TIMING.screen)
  const label = gimmickLabel(keys) ?? kind
  await pressMenu(ctx.p, keys, (shot) => shotOnce(ctx, `${label}-${shot}`))
  log(`${name} ${choice ?? 'with no answer'}`)
  try {
    if (choice === undefined) await opensAgain(ctx, before, menu, kind)
    else await handedOut(ctx, before, choice)
  } catch (error) {
    throw new Error(`${name}: ${(error as Error).message}`, { cause: error })
  }
  // The practice teams hold no Revival Blessing: its list would count as a forced one.
  note(ctx, kind === 'revive' ? 'forced' : kind)
  await gimmickShots(ctx, keys)
}
