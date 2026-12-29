// The practice run (#178, #185): a whole Gen 5 OU battle in Black 2 against the random player on
// the local Showdown server, through the add-on, in headless Chromium. One context holds two tabs
// with the script manager's stand-in (e2e/live-tabs.ts): the Showdown tab, and the Gen 5 page at
// `?live=1` on its dev server. The Showdown tab is our stand-in, or with `--client old|new`
// Showdown's own client served on the build machine, each through its driver
// (gen5-live-practice-driver.ts). It takes the first sample team, starts the battle against the
// random player and picks the lead; the Gen 5 page joins, and the game plays every turn, the
// near player's picks made in its menus by a seed (gen5-live-practice-steps.ts). The Showdown tab
// reloads, closes, ends with no warning and answers first, each at its turn
// (gen5-live-practice-scenes.ts). At every menu both parties are read from main RAM and compared.
// Showdown runs from its own copy of the checkout on its port, so the fetched checkout's config
// stays as it was (checked by its hash). The guard sits in this process; the browser reaches the
// two origins and the Showdown tab's socket alone. Frames go to the folder `--frames` names, never into
// the tracked tree (ADR 0002). Exit 1 on any miss, a request off the machine or storage left.
// `--room` asks the server for that battle room (gen5-live-practice-options.ts); `--hide-disc`
// ticks the page's box for the film sets' disc. The chance scenes (gen5-live-practice-watch.ts) are
// listed, not required.
// For one fault (#185): `--insecure` serves the built page and the Showdown tab under a host name
// that is no secure context, `--team` and `--lead` choose the player's side, and `--turns` ends the
// run once that many picks stand in Showdown's battle (gen5-live-practice-turns.ts). The run fails
// on an error the page throws and on a page that stops (gen5-live-practice-verdict.ts).
// Usage: GEN5_DUMP=<path> node scripts/gen5-live-practice.ts [--frames <dir>] [--seed <n>]
//        [--minutes 120] [--client stand-in|old|new] [--room <n>] [--hide-disc] [--insecure]
//        [--team <n>] [--lead <species>] [--turns <n>]
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from '@playwright/test'
import { runnerImport } from 'vite'

import { openTabs } from '../e2e/live-tabs.ts'
import { DOUBLES_FORMAT } from '../src/web/practice/live-names.ts'
import { waitFrames } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import { portsFor, showdownSetup, showdownTab } from './gen5-live-practice-driver.ts'
import {
  type PracticeOptions,
  practiceOptions,
  type PracticeSide,
  roomBackground,
  sideOf,
} from './gen5-live-practice-options.ts'
import type * as Picks from './gen5-live-practice-picks.ts'
import { playMenu } from './gen5-live-practice-scenes.ts'
import {
  checkParties,
  fault,
  linkLine,
  pageShot,
  pickIn,
  type OpenMenu,
  type PracticeCtx,
  saveAndStorage,
  stored,
  waitMenu,
  within,
} from './gen5-live-practice-steps.ts'
import { miss, pause } from './gen5-live-waits.ts'
import { countCanvasPresses } from './gen5-live-practice-touch.ts'
import { openingWatch, playShort } from './gen5-live-practice-turns.ts'
import {
  endFaults,
  ENDED,
  openingLine,
  secureFault,
  summary,
  wantedScenes,
  watchPage,
} from './gen5-live-practice-verdict.ts'
import { chanceWatch } from './gen5-live-practice-watch.ts'
import { hook } from './gen5-moment-follow.ts'
import { pickDump, readNumbers } from './gen5-moment-session.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import type { RequestLog } from './gen5-requests.ts'
import { chromiumArgs, INSECURE_HOST, PAGE_HOST, RUN_VIEWPORT, serve } from './gen5-shot-browser.ts'
import { addonHeader, bundleAddon } from './live-addon.ts'
import { configHash, stopLive, watchdog } from './live-run-end.ts'
import { refusedHost, unexpectedRefusals } from './live-refused.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from './live-serve.ts'
import type * as LiveTeams from './live-teams.ts'

/** The page's frames of the battle's last blocks: one every END_EVERY, END_SHOTS at most. */
const END_EVERY = 90
const END_SHOTS = 40
/** The longest wait for a menu (waitMenu's own 15 min and a margin), and for one menu's act. */
const MENU_LIMIT_MS = 16 * 60_000
const ACT_MS = 10 * 60_000

/** Plays the last blocks with a frame every END_EVERY until the page says the battle is over;
 * then the line names the result and the store empties. */
async function ending(ctx: PracticeCtx): Promise<void> {
  const live = livePage(ctx.p)
  for (let i = 1; i <= END_SHOTS && (await live.progress())?.phase !== 'ended'; i += 1) {
    await waitFrames(ctx.p, END_EVERY)
    await shot(ctx.p, ctx.frames, `end-${String(i)}`)
  }
  const line = await linkLine(ctx.p)
  log(`the end: ${JSON.stringify(await live.progress())}; the line says "${line}"`)
  if ((await live.progress())?.phase === 'ended' && ENDED.test(line)) ctx.seen.add('winner')
  else miss(ctx, 'the page did not reach the end with its line')
  for (let i = 0; i < 120 && ctx.module.keysLeft(ctx.tabs.store).length > 0; i += 1)
    await pause(250)
  const left = ctx.module.keysLeft(ctx.tabs.store)
  if (left.length === 0) ctx.seen.add('storeEmpty')
  else miss(ctx, `the store still holds ${left.join(', ')}`)
  await pageShot(ctx, 'end')
  await ctx.showdown.frame(ctx.s, ctx.frames, 'showdown-end').catch((error: unknown) => {
    log(`no frame of the Showdown tab at the end: ${String(error)}`)
  })
}

/** The disc box when the run asks for it, Join my battle, the dump, then every menu to the end. */
async function battle(ctx: PracticeCtx, { dump, hideDisc, turns }: Run): Promise<void> {
  await ctx.p.locator('#join:not([disabled])').waitFor({ timeout: 120_000 })
  if (hideDisc) {
    await ctx.p.locator('#hide-disc').check()
    log(`the disc box is ${(await ctx.p.locator('#hide-disc').isChecked()) ? '' : 'not '}ticked`)
  }
  await pageShot(ctx, 'before-join')
  await ctx.p.locator('#join').click()
  for (let i = 0; i < 240 && stored(ctx) === undefined; i += 1) await pause(250)
  if (ctx.battle === undefined) throw new Error('the store holds no battle ready for its menu')
  await pause(1_000)
  log(`joined: the page ${JSON.stringify(await livePage(ctx.p).progress())}`)
  await pageShot(ctx, 'waiting')
  await pickDump(ctx.p, dump)
  await hook(ctx.p).uncapped()
  const next = () => within(waitMenu(ctx), MENU_LIMIT_MS, 'the wait for the next menu')
  if (turns !== undefined) {
    await shortBattle(ctx, turns, next)
    return
  }
  for (let open = await next(); open !== 'end'; open = await next()) {
    await within(atMenu(ctx, open), ACT_MS, open.name)
  }
  await within(ending(ctx), ACT_MS, 'the end')
}

/** The game's menus until `turns` picks stand, each the seeded pick, with a frame of the game and
 * of the Showdown tab once it stood. */
async function shortBattle(
  ctx: PracticeCtx,
  turns: number,
  next: () => Promise<OpenMenu | 'end'>,
): Promise<void> {
  const play = async (open: OpenMenu) => {
    await atFirst(ctx, open)
    await shot(ctx.p, ctx.frames, `menu-${open.name}`)
    return (await pickIn(ctx, open, ctx.module.practicePick(open.request, ctx.prng))).press
  }
  const after = async ({ name }: OpenMenu) => {
    await waitFrames(ctx.p, END_EVERY)
    await shot(ctx.p, ctx.frames, `after-${name}`)
    await ctx.showdown.frame(ctx.s, ctx.frames, `showdown-${name}`)
  }
  await playShort(ctx, turns, {
    next,
    play: (open) => within(play(open), ACT_MS, open.name),
    after: (open) => within(after(open), ACT_MS, open.name),
    ended: () => within(ending(ctx), ACT_MS, 'the end'),
  })
  await shot(ctx.p, ctx.frames, 'last')
}

/** Both parties at a menu, and at the first one the page's frame and the opening's length. */
async function atFirst(ctx: PracticeCtx, open: OpenMenu): Promise<void> {
  await checkParties(ctx, open.name)
  if (ctx.menus !== 1) return
  log(openingLine((await hook(ctx.p).runReport()).marks))
  await pageShot(ctx, 'first-menu')
}

/** One menu: both parties, its frames, then the scene due or the seeded pick. */
async function atMenu(ctx: PracticeCtx, open: OpenMenu): Promise<void> {
  await atFirst(ctx, open)
  if (ctx.menus === 1 || open.menu !== 'turn') await shot(ctx.p, ctx.frames, `menu-${open.name}`)
  ctx.seen.add(open.menu)
  await playMenu(ctx, open)
}

interface Run extends PracticeOptions {
  readonly live: Live
  readonly origin: string
  readonly dump: string
  readonly deadline: number
  readonly packed: LiveTeams.PackedTeam
  /** The team's place in the stand-in's list of all the sample teams, and the lead's in it. */
  readonly side: PracticeSide
}

/** The run's context at the battle's start, with the chance scenes' watch; a miss when the
 * battle is not in the room the run asked for. */
function practiceCtx(
  run: Run,
  start: Pick<PracticeCtx, 's' | 'room' | 'tabs' | 'p' | 'showdown' | 'module'>,
): PracticeCtx {
  const ctx: PracticeCtx = {
    ...start,
    prng: start.module.practicePrng(run.seed),
    numbers: readNumbers(),
    frames: run.frames,
    deadline: run.deadline,
    seen: new Set(),
    played: new Set(),
    misses: [],
    at: {},
    menus: 0,
    keys: 0,
    taps: 0,
    parties: { checked: 0, same: 0 },
  }
  ctx.watch = run.turns === undefined ? chanceWatch(ctx) : openingWatch(ctx)
  if (run.room !== undefined && start.room !== run.room.id)
    miss(ctx, `the battle is in ${start.room}, not in ${run.room.id}`)
  return ctx
}

/** The add-on's match and what the browser may reach: the Showdown tab on loopback, beside the
 * dev server and its socket, or with `--insecure` under the page's host beside the built page. */
function setupOf({ client, origin, insecure }: Run) {
  if (insecure) return showdownSetup(client, origin, undefined, INSECURE_HOST)
  return showdownSetup(client, origin, `ws://${PAGE_HOST}:${new URL(origin).port}/`)
}

/** The browser's part: the two tabs, the battle, and the checks on what left the tabs. */
async function inBrowser(run: Run, module: typeof Picks): Promise<number> {
  const { code } = await bundleAddon()
  const setup = setupOf(run)
  const header = { pageOrigin: run.origin, ...setup.header, showdown: true }
  const script = addonHeader({ ...header, builtAt: Date.now() }) + code
  const args = chromiumArgs(run.insecure ? INSECURE_HOST : PAGE_HOST)
  const browser = await chromium.launch({ args })
  try {
    // EmulatorJS keeps the screen awake while a game runs. A visitor's browser grants that, and
    // headless Chromium refuses it, which EmulatorJS leaves as an error that the page threw.
    const context = { viewport: RUN_VIEWPORT, permissions: ['screen-wake-lock'] }
    const options = { sockets: setup.sockets, context }
    const tabs = await openTabs(browser, script, setup.origins, options)
    const showdown = showdownTab(run.client, setup.origin, run.packed, run.side)
    const found = await showdown.findBattle(tabs, run.frames)
    const background = roomBackground(found.room, run.format)
    log(`the Showdown tab (${run.client}) is in ${found.room} on ${background}`)
    let requests: RequestLog | undefined
    const errors: string[] = []
    const p = await tabs.open(`${run.origin}/?live=1`, (tab) => {
      requests = watchPage(tab, run.origin, errors)
      void tab.addInitScript(countCanvasPresses)
    })
    const ctx = practiceCtx(run, { ...found, tabs, p, showdown, module })
    await played(ctx, run)
    checkOutside(ctx, run, requests)
    await saveAndStorage(ctx)
    await endFaults(ctx, errors)
    const wanted = wantedScenes(run.format === DOUBLES_FORMAT)
    return summary(ctx, {
      wanted,
      errors,
      ...(run.turns === undefined ? {} : { turns: run.turns }),
    })
  } finally {
    await browser.close()
  }
}

/** The battle, on a page that is as insecure as asked; a fault of it goes to the log. */
async function played(ctx: PracticeCtx, run: Run): Promise<void> {
  try {
    const secure = await secureFault(ctx.p, run.insecure)
    if (secure !== undefined) throw new Error(secure)
    await battle(ctx, run)
  } catch (error) {
    await fault(ctx, error)
  }
}

/** The checks on what left the tabs and the machine. */
function checkOutside(ctx: PracticeCtx, run: Run, requests: RequestLog | undefined): void {
  const { tabs } = ctx
  const hosts = run.live.showdown.refused().map(refusedHost)
  log(
    `the guard refused ${JSON.stringify(hosts)}; the browser aborted ${JSON.stringify(tabs.aborted)}`,
  )
  if (unexpectedRefusals(run.live.showdown.refused()).length > 0)
    miss(ctx, 'the server asked for another host')
  if (tabs.aborted.length > 0 || tabs.errors.length > 0)
    miss(ctx, `tabs: ${tabs.errors.join('; ')}`)
  log(requests?.summary() ?? 'no requests seen')
  if (requests?.failed !== false) miss(ctx, 'the Gen 5 page made a request it must not')
}

/** The player's side of `options` among the sample teams, with the team in its packed form. */
async function playerSide(options: PracticeOptions) {
  const path = join(GEN5_PATHS.repo, 'scripts', 'live-teams.ts')
  const runner = { configFile: false, logLevel: 'silent' } as const
  const lists = (await runnerImport<typeof LiveTeams>(path, runner)).module
  const side = sideOf(lists.PRACTICE_TEAMS, options.format, options.team, options.lead)
  const packed = lists.offeredTeams()[side.at]
  if (packed === undefined)
    throw new Error(`gen5-live-practice: no sample team in ${options.format}`)
  const lead = typeof side.lead === 'number' ? side.lead : undefined
  const species = lead === undefined ? '' : lists.PRACTICE_TEAMS[side.at]?.sets[lead]?.species
  log(`the player's team: ${packed.name}${species ? `, ${species} leading` : ''}`)
  return { side, packed }
}

async function main(): Promise<void> {
  const options = practiceOptions(process.argv.slice(2))
  const { client, seed, room } = options
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  const path = join(GEN5_PATHS.repo, 'scripts', 'gen5-live-practice-picks.ts')
  const runner = { configFile: false, logLevel: 'silent' } as const
  const { module } = await runnerImport<typeof Picks>(path, runner)
  const player = await playerSide(options)
  mkdirSync(options.frames, { recursive: true })
  const before = configHash()
  log(
    `gen5-live-practice: client ${client}, format ${options.format}, seed ${String(seed)}, ${String(options.minutes)} minutes; ${sampleLine()}`,
  )
  if (room !== undefined) log(`the run asks for the room ${room.id} on ${room.background}`)
  const deadline = Date.now() + options.minutes * 60_000
  await buildLivePages(LIVE_FOLDERS.run)
  const first = room === undefined ? {} : { firstBattle: room.n }
  const ports = portsFor(client)
  const live = await startLive({ host: false, ports, seed, folder: LIVE_FOLDERS.run, ...first })
  watchdog('gen5-live-practice', live, deadline)
  if (client !== 'stand-in' && live.client === undefined) {
    await stopLive(live)
    throw new Error("gen5-live-practice: Showdown's client did not start; see the line above")
  }
  const { insecure } = options
  const served = await serve(insecure, ports.page)
  const origin = `http://${insecure ? INSECURE_HOST : PAGE_HOST}:${String(served.port)}`
  try {
    const run = { ...options, ...player, live, origin, dump, deadline }
    process.exitCode = await inBrowser(run, module)
  } finally {
    await served.close()
    await stopLive(live)
  }
  const after = configHash()
  log(`the fetched checkout's config: ${before} before, ${after} after`)
  if (after !== before) process.exitCode = 1
  log(sampleLine())
  process.exit()
}

if (import.meta.main) await main()
