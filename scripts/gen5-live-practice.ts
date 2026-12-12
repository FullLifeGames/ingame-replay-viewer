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
// `--room` asks the server for that battle room, `film` for the first one on a film set
// (gen5-live-practice-options.ts); `--hide-disc` ticks the page's box for the film sets' disc. The
// chance scenes (gen5-live-practice-watch.ts) are listed, not required.
// Usage: GEN5_DUMP=<path> node scripts/gen5-live-practice.ts [--frames <dir>] [--seed <n>]
//        [--minutes 120] [--client stand-in|old|new] [--room <n>|film] [--hide-disc]
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium, type Page } from '@playwright/test'
import { runnerImport } from 'vite'

import { openTabs } from '../e2e/live-tabs.ts'
import { backgroundOf } from '../src/gen5/background.ts'
import { livePage, shot, waitFrames } from './gen5-live-page.ts'
import { portsFor, showdownSetup, showdownTab } from './gen5-live-practice-driver.ts'
import { type PracticeOptions, practiceOptions } from './gen5-live-practice-options.ts'
import type * as Picks from './gen5-live-practice-picks.ts'
import { playMenu } from './gen5-live-practice-scenes.ts'
import {
  checkParties,
  fault,
  linkLine,
  miss,
  pageShot,
  pause,
  type OpenMenu,
  type PracticeCtx,
  saveAndStorage,
  stored,
  waitMenu,
  within,
} from './gen5-live-practice-steps.ts'
import { countCanvasPresses } from './gen5-live-practice-touch.ts'
import { chanceLine, chanceWatch } from './gen5-live-practice-watch.ts'
import { hook } from './gen5-moment-follow.ts'
import { pickDump, readNumbers } from './gen5-moment-session.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { isLocalRequest, RequestLog } from './gen5-requests.ts'
import { CHROMIUM_ARGS, PAGE_HOST, RUN_VIEWPORT, serve } from './gen5-shot-browser.ts'
import { addonHeader, bundleAddon } from './live-addon.ts'
import { refusedHost, unexpectedRefusals } from './live-refused.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from './live-serve.ts'
import type * as LiveTeams from './live-teams.ts'
import { REPO_DIR } from './rom-paths.ts'

const CHECKOUT_CONFIG = join(REPO_DIR, '.cache', 'showdown', 'server', 'config', 'config.js')
/** The page's frames of the battle's last blocks: one every END_EVERY, END_SHOTS at most. */
const END_EVERY = 90
const END_SHOTS = 40
const ENDED = /won\.$|tie\.$/
const STOP_MS = 60_000
/** The longest wait for a menu (waitMenu's own 15 min and a margin), and for one menu's act. */
const MENU_LIMIT_MS = 16 * 60_000
const ACT_MS = 10 * 60_000
/** How long past the deadline the run may take before it exits by itself. */
const WATCHDOG_MS = 5 * 60_000
/** How long the watchdog gives the server's group to end before it exits. */
const EXIT_MS = 10_000

const configHash = () => createHash('sha256').update(readFileSync(CHECKOUT_CONFIG)).digest('hex')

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
async function battle(ctx: PracticeCtx, { dump, hideDisc }: Run): Promise<void> {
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
  for (let open = await next(); open !== 'end'; open = await next()) {
    await within(atMenu(ctx, open), ACT_MS, open.name)
  }
  await within(ending(ctx), ACT_MS, 'the end')
}

/** One menu: both parties, its frames, then the scene due or the seeded pick. */
async function atMenu(ctx: PracticeCtx, open: OpenMenu): Promise<void> {
  await checkParties(ctx, open.name)
  if (ctx.menus === 1) await pageShot(ctx, 'first-menu')
  if (ctx.menus === 1 || open.menu !== 'turn') await shot(ctx.p, ctx.frames, `menu-${open.name}`)
  ctx.seen.add(open.menu)
  await playMenu(ctx, open)
}

/** Every scene the run must show. */
const WANTED = [
  'turn',
  'fainted',
  'move',
  'switch',
  'reload',
  'closed',
  'lost-closed',
  'crashed',
  'lost-crashed',
  'showdownFirst',
  'winner',
  'storeEmpty',
]

/** The run's summary; 0 when every scene came and nothing missed. */
function summary(ctx: PracticeCtx): number {
  const lacking = WANTED.filter((scene) => !ctx.seen.has(scene))
  const { menus, keys, taps, parties } = ctx
  log(
    `turns ${String(ctx.battle?.turn() ?? 0)}, menus ${String(menus)}, keys ${String(keys)}, taps ${String(taps)}`,
  )
  log(
    `parties as the request and the backend at ${String(parties.same)} of ${String(parties.checked)} menus`,
  )
  log(`scenes met: ${[...ctx.seen].join(', ')}; lacking: ${lacking.join(', ') || 'none'}`)
  log(chanceLine(ctx.seen))
  log(`misses: ${String(ctx.misses.length)}`)
  return lacking.length === 0 && ctx.misses.length === 0 ? 0 : 1
}

/** Watches the Gen 5 page's requests: each to its own origin, none with a body. */
function watchPage(p: Page, origin: string): RequestLog {
  const requests = new RequestLog(false, origin)
  p.on('request', (request) => {
    const body = request.postDataBuffer()
    const url = request.url()
    const fault = requests.seen({ method: request.method(), url, bodyBytes: body?.length })
    if (!isLocalRequest(url, origin)) requests.refuse(url, 'off the page’s origin')
    if (fault !== undefined) log(`FAULT ${fault}`)
  })
  p.on('console', (message) => {
    if (message.type() === 'error') log(`console error: ${message.text()}`)
  })
  p.on('pageerror', (error) => {
    log(`pageerror ${error.message}`)
  })
  return requests
}

interface Run extends PracticeOptions {
  readonly live: Live
  readonly origin: string
  readonly dump: string
  readonly deadline: number
  readonly team: LiveTeams.PackedTeam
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
  ctx.watch = chanceWatch(ctx)
  if (run.room !== undefined && start.room !== run.room.id)
    miss(ctx, `the battle is in ${start.room}, not in ${run.room.id}`)
  return ctx
}

/** The browser's part: the two tabs, the battle, and the checks on what left the tabs. */
async function inBrowser(run: Run, module: typeof Picks): Promise<number> {
  const { code } = await bundleAddon()
  const pageSocket = `ws://${PAGE_HOST}:${new URL(run.origin).port}/`
  const setup = showdownSetup(run.client, run.origin, pageSocket)
  const header = { pageOrigin: run.origin, ...setup.header, showdown: true }
  const script = addonHeader({ ...header, builtAt: Date.now() }) + code
  const browser = await chromium.launch({ args: CHROMIUM_ARGS })
  try {
    const options = { sockets: setup.sockets, context: { viewport: RUN_VIEWPORT } }
    const tabs = await openTabs(browser, script, setup.origins, options)
    const showdown = showdownTab(run.client, setup.origin, run.team)
    const found = await showdown.findBattle(tabs, run.frames)
    log(`the Showdown tab (${run.client}) is in ${found.room} on ${backgroundOf(found.room)}`)
    let requests: RequestLog | undefined
    const p = await tabs.open(`${run.origin}/?live=1`, (tab) => {
      requests = watchPage(tab, run.origin)
      void tab.addInitScript(countCanvasPresses)
    })
    const ctx = practiceCtx(run, { ...found, tabs, p, showdown, module })
    try {
      await battle(ctx, run)
    } catch (error) {
      await fault(ctx, error)
    }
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
    await saveAndStorage(ctx)
    return summary(ctx)
  } finally {
    await browser.close()
  }
}

/** Ends `live` within STOP_MS; its stop once hung with no process left (plan risk). */
async function stopLive(live: Live): Promise<void> {
  const late = new Promise((resolve) => setTimeout(resolve, STOP_MS, 'late'))
  const end = await Promise.race([live.stop().then(() => 'stopped'), late])
  log(`live play ${String(end)}`)
}

/** A call into the browser that never answers must not hold the heavy slot past the deadline:
 * five minutes after it the run ends Showdown's process group and exits 1. */
function watchdog(live: Live, deadline: number): void {
  setTimeout(
    () => {
      log('gen5-live-practice: the deadline passed by five minutes; exit 1')
      // The stop sends its first signal to the server's group at once.
      void live.stop()
      setTimeout(() => process.exit(1), EXIT_MS)
    },
    deadline + WATCHDOG_MS - Date.now(),
  ).unref()
}

async function main(): Promise<void> {
  const options = practiceOptions(process.argv.slice(2))
  const { client, seed, room } = options
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  const path = join(GEN5_PATHS.repo, 'scripts', 'gen5-live-practice-picks.ts')
  const runner = { configFile: false, logLevel: 'silent' } as const
  const { module } = await runnerImport<typeof Picks>(path, runner)
  const teamsPath = join(GEN5_PATHS.repo, 'scripts', 'live-teams.ts')
  const [team] = (await runnerImport<typeof LiveTeams>(teamsPath, runner)).module.packedTeams()
  if (team === undefined) throw new Error('gen5-live-practice: no sample team')
  mkdirSync(options.frames, { recursive: true })
  const before = configHash()
  log(
    `gen5-live-practice: client ${client}, seed ${String(seed)}, ${String(options.minutes)} minutes; ${sampleLine()}`,
  )
  if (room !== undefined) log(`the run asks for the room ${room.id} on ${room.background}`)
  const deadline = Date.now() + options.minutes * 60_000
  await buildLivePages(LIVE_FOLDERS.run)
  const first = room === undefined ? {} : { firstBattle: room.n }
  const ports = portsFor(client)
  const live = await startLive({ host: false, ports, seed, folder: LIVE_FOLDERS.run, ...first })
  watchdog(live, deadline)
  if (client !== 'stand-in' && live.client === undefined) {
    await stopLive(live)
    throw new Error("gen5-live-practice: Showdown's client did not start; see the line above")
  }
  const served = await serve(false)
  const origin = `http://${PAGE_HOST}:${String(served.port)}`
  try {
    const run = { ...options, live, origin, dump, deadline, team }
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
