// The Showdown tab's scenes of the practice run (#178), each at a turn's menu of the game: a reload
// of the tab that keeps the menu open; a close, then a pick the tab misses, which the game asks
// again once the battle's address is open in a new tab; the same after an end with no warning, as
// Android may end a tab; and the tab's own answer, which closes the game's menu. Each act on the
// Showdown tab goes through its driver (gen5-live-practice-driver.ts), whichever client it is.
import { SAID } from '../src/web/practice/live-said.ts'
import { waitFrames } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import type { PracticeScene } from './gen5-live-practice-picks.ts'
import {
  linkLine,
  type OpenMenu,
  pageShot,
  pickIn,
  type PracticeCtx,
  stored,
} from './gen5-live-practice-steps.ts'
import { leftMenu, miss, pause } from './gen5-live-waits.ts'
import { readyForTouch } from './gen5-live-practice-touch.ts'
import { log } from './gen5-page.ts'

/** Frames after the page left a menu the Showdown tab answered: its close fails within 600. */
const CLOSE_FRAMES = 700
/** Wall time for a line to come, and the page's wait for an answer with a margin. */
const LINE_MS = 30_000
const SILENT_MS = 25_000
const LOOK_MS = 250

/** Waits until the line for the Showdown tab says `line`; false after `ms`. */
async function lineSays(ctx: PracticeCtx, line: string, ms: number): Promise<boolean> {
  const until = Date.now() + ms
  while ((await linkLine(ctx.p)) !== line) {
    if (Date.now() > until) return false
    await pause(LOOK_MS)
  }
  return true
}

/** Waits until the page stands at the menu of `rqid` once more; false after LINE_MS. */
async function menuAgain(ctx: PracticeCtx, rqid: number): Promise<boolean> {
  const until = Date.now() + LINE_MS
  for (;;) {
    const now = await livePage(ctx.p).progress()
    if (now?.phase === 'menu' && now.rqid === rqid) return true
    if (Date.now() > until) return false
    await pause(LOOK_MS)
  }
}

const pick = (ctx: PracticeCtx, open: OpenMenu) => ctx.module.practicePick(open.request, ctx.prng)

/** A reload of the Showdown tab at a menu: the menu stays open, and the pick goes through. */
async function reloadScene(ctx: PracticeCtx, open: OpenMenu): Promise<void> {
  const [before] = ctx.module.storedMessages(ctx.tabs.store)
  await ctx.showdown.reload(ctx.tabs, ctx.s)
  const until = Date.now() + LINE_MS
  while (ctx.module.storedMessages(ctx.tabs.store)[0] === before && Date.now() < until)
    await pause(LOOK_MS)
  await pause(2_000)
  stored(ctx)
  const now = await livePage(ctx.p).progress()
  const line = await linkLine(ctx.p)
  log(
    `${open.name}: reloaded the Showdown tab; the page ${JSON.stringify(now)}, the line "${line}"`,
  )
  if (now?.phase === 'menu' && now.rqid === open.rqid && line === '') ctx.seen.add('reload')
  else miss(ctx, `${open.name}: the menu did not stay open through the reload`)
  await pickIn(ctx, open, pick(ctx, open))
}

/** The battle's address in a new tab after a pick the closed tab missed: the tab keeps the
 * player's name, the line says so, the game opens the same menu again, and a new pick goes
 * through. */
async function lostPick(ctx: PracticeCtx, open: OpenMenu, name: string, scene: string) {
  ctx.s = await ctx.showdown.reopen(ctx.tabs, ctx.room, name)
  const named = await ctx.showdown.name(ctx.s)
  log(`${open.name}: the new tab is named "${named}"`)
  if (named !== name) miss(ctx, `${open.name}: the new tab is named "${named}", not "${name}"`)
  const said = await lineSays(ctx, SAID.lost, LINE_MS)
  const again = await menuAgain(ctx, open.rqid)
  await waitFrames(ctx.p, 120)
  await shot(ctx.p, ctx.frames, `menu-again-${scene}`)
  await pageShot(ctx, `link-lost-${scene}`)
  log(
    `${open.name}: the new tab is in the battle; lost line ${String(said)}, menu again ${String(again)}`,
  )
  if (said && again) ctx.seen.add(`lost-${scene}`)
  else miss(ctx, `${open.name}: the missed pick did not open the menu again with its line`)
  await pickIn(ctx, { ...open, name: `${open.name}-again` }, pick(ctx, open))
}

/** The Showdown tab closes at a menu: the line says so, also after the page's wait for an
 * answer, since the tab's state comes first (R104). */
async function closedScene(ctx: PracticeCtx, open: OpenMenu): Promise<void> {
  const name = await ctx.showdown.name(ctx.s)
  await ctx.showdown.close(ctx.s)
  const closed = await lineSays(ctx, SAID.closed, LINE_MS)
  await pageShot(ctx, 'link-closed')
  await pickIn(ctx, open, pick(ctx, open))
  await pause(SILENT_MS)
  const after = await linkLine(ctx.p)
  log(
    `${open.name}: closed the Showdown tab; closed line ${String(closed)}, after the wait "${after}"`,
  )
  if (closed && after === SAID.closed) ctx.seen.add('closed')
  else miss(ctx, `${open.name}: the line did not say the tab was closed`)
  await lostPick(ctx, open, name, 'closed')
}

/** The Showdown tab ends with no warning at a menu: the page's line asks for it once the pick
 * waited 10 s. The pick goes by touch once the page can take it (R48). */
async function crashedScene(ctx: PracticeCtx, open: OpenMenu): Promise<void> {
  const name = await ctx.showdown.name(ctx.s)
  const crashed = await ctx.showdown.crash(ctx.s)
  log(`${open.name}: the Showdown tab ${crashed ? 'crashed' : 'did not crash'} and is gone`)
  if (!crashed) miss(ctx, `${open.name}: the Showdown tab did not crash`)
  await readyForTouch(ctx)
  ctx.touch = true
  await pickIn(ctx, open, pick(ctx, open))
  const silent = await lineSays(ctx, SAID.noAnswer, SILENT_MS)
  await pageShot(ctx, 'link-no-answer')
  log(`${open.name}: ended the Showdown tab with no warning; no-answer line ${String(silent)}`)
  if (silent) ctx.seen.add('crashed')
  else miss(ctx, `${open.name}: the line did not ask for the Showdown tab`)
  await lostPick(ctx, open, name, 'crashed')
}

/** The Showdown tab answers first while the game's menu stands open: the page closes the menu and
 * hands out nothing. At a double's first menu that is the page's close by keys, as no message has
 * told it the client's words yet. */
async function answeredFirst(
  ctx: PracticeCtx,
  open: OpenMenu,
  scene: 'firstClose' | 'showdownFirst',
): Promise<void> {
  const live = livePage(ctx.p)
  const count = (await live.choices()).length
  const option = pick(ctx, open)
  await ctx.showdown.ownChoice(ctx.s, ctx.room, `${option.choice}|${String(open.rqid)}`)
  if (!(await leftMenu(ctx.p, ctx.deadline, open.rqid))) {
    miss(ctx, `${open.name}: the menu did not close after the Showdown tab chose`)
    return
  }
  await waitFrames(ctx.p, CLOSE_FRAMES)
  await shot(ctx.p, ctx.frames, 'showdown-first-closed')
  const stopped = (await live.progress())?.phase === 'stopped'
  const handed = (await live.choices()).length - count
  log(
    `${open.name}: the Showdown tab chose ${option.choice}; the page handed out ${String(handed)}`,
  )
  if (handed === 0 && !stopped) ctx.seen.add(scene)
  else miss(ctx, `${open.name}: the close ${stopped ? 'stopped the page' : 'handed out a choice'}`)
}

const showdownFirstScene = (ctx: PracticeCtx, open: OpenMenu) =>
  answeredFirst(ctx, open, 'showdownFirst')
const firstCloseScene = (ctx: PracticeCtx, open: OpenMenu) => answeredFirst(ctx, open, 'firstClose')

const SCENES: Record<PracticeScene, (ctx: PracticeCtx, open: OpenMenu) => Promise<void>> = {
  reload: reloadScene,
  closed: closedScene,
  crashed: crashedScene,
  showdownFirst: showdownFirstScene,
  firstClose: firstCloseScene,
}

/** Plays the scene due at the open menu, or the seeded pick when none is due. */
export async function playMenu(ctx: PracticeCtx, open: OpenMenu): Promise<void> {
  const scene = ctx.module.sceneDue(open.menu, ctx.battle?.turn() ?? 0, ctx.played, open.request)
  if (scene === undefined) {
    await pickIn(ctx, open, pick(ctx, open))
    return
  }
  ctx.played.add(scene)
  log(`${open.name}: scene ${scene}`)
  await SCENES[scene](ctx, open)
}
