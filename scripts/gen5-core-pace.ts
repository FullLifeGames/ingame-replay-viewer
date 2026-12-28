// The trial of two builds of the Gen 5 page's core beside each other (#266): two tabs play the same
// simulated battle (gen5-live-battle.ts), one core each, up to the first menu. Then one tab runs
// while the other is paused, in pairs that swap the order, so the machine's load hits both alike. A
// frame's time is the 10th percentile of the loop's passes, which holds still on shared cores where
// frames a second do not. A build is a folder of scripts/gen5-core-build.ts, or `emulatorjs` for
// the published core. Two tabs need about 5.5 GB. No frame of the game is saved.
// Usage: GEN5_DUMP=<path> node scripts/gen5-core-pace.ts <build> <build> [--pairs 3] [--span 9]
//        [--browser chromium|firefox]
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Browser, Page } from '@playwright/test'
import { runnerImport } from 'vite'

import { OWN_CORE_PATH } from '../src/gen5/unpacker.ts'
import type * as LiveBattle from './gen5-live-battle.ts'
import { livePage } from './gen5-live-page.ts'
import { hook } from './gen5-moment-follow.ts'
import { log, sampleLine, waitForStart } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { descendants, loadAverage } from './gen5-proc.ts'
import { PAGE_HOST, RUN_VIEWPORT, serve } from './gen5-shot-browser.ts'
import { startBrowser } from './live-room-browser.ts'

const MENU_MS = 15 * 60_000
/** Between a tab's start and its window, for the browser to settle. */
const SETTLE_MS = 1500
/** A clock tick of /proc/<pid>/stat. */
const TICK_MS = 10
/** The published core and our compiler's own copy of it count as equal within this share. */
const EQUAL = 0.07
/** The share of a frame's time a build has to save in the middle pair. */
const WANTED = 0.1

/** One window of one core, in ms: the passes' 10th percentile and median, the frames a second,
 * and the browser's processor time a frame, all its processes. */
export interface CorePace {
  readonly p10: number
  readonly median: number
  readonly fps: number
  readonly cpuMs: number
}

export type Pair = readonly [CorePace, CorePace]

const quantile = (sorted: readonly number[], share: number) =>
  sorted[Math.floor(share * (sorted.length - 1))] ?? 0

export function paceOfTimes(
  times: readonly number[],
  { frames, ms, cpuMs }: { frames: number; ms: number; cpuMs: number },
): CorePace {
  if (frames === 0) throw new Error('gen5-core-pace: the game drew no frame in the window')
  const sorted = times.toSorted((a, b) => a - b)
  return {
    p10: quantile(sorted, 0.1),
    median: quantile(sorted, 0.5),
    fps: (1000 * frames) / ms,
    cpuMs: cpuMs / frames,
  }
}

/** Which core runs first and which second in the pair `at`. */
export const orderOf = (at: number): readonly [0 | 1, 0 | 1] => (at % 2 === 0 ? [0, 1] : [1, 0])

/** The share of the first core's time a frame that the second one saves. */
export const gainOf = ([first, second]: Pair) => 1 - second.p10 / first.p10

export function verdict(pairs: readonly Pair[]) {
  const gains = pairs.map(gainOf).toSorted((a, b) => a - b)
  const middle = quantile(gains, 0.5)
  return {
    gains: pairs.map(gainOf),
    middle,
    won: gains.every((gain) => gain > 0) && middle >= WANTED,
    equal: Math.abs(middle) <= EQUAL,
  }
}

interface Tab {
  readonly build: string
  readonly page: Page
}

interface Passes {
  corePasses?: number[]
}

/** Runs in the page before its scripts: times each pass of the core's loop, through the two calls
 * that src/web/gen5/core-runtime.ts gives the core's factory. */
function timePasses(): void {
  const passes: number[] = []
  ;(globalThis as Passes).corePasses = passes
  const assign = Object.assign.bind(Object)
  Object.assign = (target: object, ...from: Partial<Record<string, () => unknown>>[]) => {
    const [calls] = from
    const { preMainLoop, postMainLoop } = calls ?? {}
    if (!preMainLoop || !postMainLoop) return assign(target, ...from) as object
    let at = 0
    return assign(target, {
      preMainLoop: () => {
        const runs = preMainLoop()
        at = performance.now()
        return runs
      },
      postMainLoop: () => {
        passes.push(performance.now() - at)
        postMainLoop()
      },
    })
  }
}

interface Pausing {
  EJS_emulator?: { pause(dontUpdate: boolean): void; play(dontUpdate: boolean): void }
}

const setRunning = (page: Page, on: boolean) =>
  page.evaluate((run) => {
    const emulator = (globalThis as Pausing).EJS_emulator
    if (run) emulator?.play(true)
    else emulator?.pause(true)
  }, on)

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The processor time of every process of the browser so far. */
function cpuMs(): number {
  let ticks = 0
  for (const pid of descendants(process.pid)) {
    try {
      const stat = readFileSync(`/proc/${String(pid)}/stat`, 'utf8')
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
      ticks += Number(fields[11]) + Number(fields[12])
    } catch {
      // The process ended between the list and the read.
    }
  }
  return ticks * TICK_MS
}

/** Waits until the page stands at the battle's first menu. */
async function untilMenu(page: Page): Promise<void> {
  const until = Date.now() + MENU_MS
  for (;;) {
    const now = await livePage(page).progress()
    if (now?.phase === 'menu') return
    if (now?.phase === 'stopped' || Date.now() > until)
      throw new Error(`gen5-core-pace: no menu, the page says ${JSON.stringify(now)}`)
    await sleep(500)
  }
}

/** A tab with `build` at the battle's first menu, paused. */
async function openTab(browser: Browser, port: number, build: string, dump: string): Promise<Tab> {
  const page = await (await browser.newContext({ viewport: RUN_VIEWPORT })).newPage()
  page.on('pageerror', (error) => {
    log(`${build}: page error ${error.message}`)
  })
  await page.addInitScript(timePasses)
  const published = build === 'emulatorjs'
  const path = join(GEN5_PATHS.core, build, 'melonds-wasm.data')
  if (!published) await page.route(`**${OWN_CORE_PATH}`, (route) => route.fulfill({ path }))
  const query = `?live=1${published ? '&core=emulatorjs' : ''}`
  await page.goto(`http://${PAGE_HOST}:${String(port)}/${query}`)
  await page.waitForFunction(
    () => (globalThis as { gen5?: { live?: unknown } }).gen5?.live !== undefined,
  )
  const script = join(GEN5_PATHS.repo, 'scripts/gen5-live-battle.ts')
  const { module } = await runnerImport<typeof LiveBattle>(script, {
    configFile: false,
    logLevel: 'silent',
  })
  const run = new module.LiveRun(module.LIVE_SEED)
  for (const text of run.game.messages.p1) await livePage(page).receive(module.LIVE_ROOM, text)
  await page.setInputFiles('#dump', dump)
  await waitForStart(page)
  await hook(page).uncapped()
  const begin = Date.now()
  await untilMenu(page)
  await hook(page).uncapped(false)
  await setRunning(page, false)
  log(`${build}: first menu ${((Date.now() - begin) / 1000).toFixed(0)} s after the start`)
  return { build, page }
}

/** One window of `span` ms of one tab, which runs for it alone. */
async function windowOf({ build, page }: Tab, span: number): Promise<CorePace> {
  await setRunning(page, true)
  await sleep(SETTLE_MS)
  await page.evaluate(() => (globalThis as Passes).corePasses?.splice(0))
  const [cpu, from, at] = [cpuMs(), await livePage(page).frames(), performance.now()]
  await sleep(span)
  const frames = (await livePage(page).frames()) - from
  const ms = performance.now() - at
  const used = cpuMs() - cpu
  const times = await page.evaluate(() => (globalThis as Passes).corePasses ?? [])
  await setRunning(page, false)
  const pace = paceOfTimes(times, { frames, ms, cpuMs: used })
  log(
    `${build}: ms a frame p10 ${pace.p10.toFixed(1)}, median ${pace.median.toFixed(1)}; ` +
      `${pace.fps.toFixed(1)} frames a second; processor ${pace.cpuMs.toFixed(0)} ms a frame; load ${loadAverage()}`,
  )
  return pace
}

async function pairOf(tabs: readonly [Tab, Tab], at: number, span: number): Promise<Pair> {
  const [first, second] = orderOf(at)
  const early = await windowOf(tabs[first], span)
  const late = await windowOf(tabs[second], span)
  return first === 0 ? [early, late] : [late, early]
}

const percent = (share: number) => `${(share * 100).toFixed(1)} %`

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      pairs: { type: 'string', default: '3' },
      span: { type: 'string', default: '9' },
      browser: { type: 'string', default: 'chromium' },
    },
  })
  const [first, second] = positionals
  const dump = process.env.GEN5_DUMP
  if (first === undefined || second === undefined || dump === undefined)
    throw new Error('gen5-core-pace: name two builds, and the game file in GEN5_DUMP')
  const served = await serve(false)
  const { browser } = await startBrowser({
    browser: values.browser === 'firefox' ? 'firefox' : 'chromium',
    ratio: 1,
  })
  try {
    const open = (build: string) => openTab(browser, served.port, build, dump)
    const tabs = [await open(first), await open(second)] as const
    log(sampleLine())
    const pairs: Pair[] = []
    for (let at = 0; at < Number(values.pairs); at += 1)
      pairs.push(await pairOf(tabs, at, Number(values.span) * 1000))
    const { gains, middle, won, equal } = verdict(pairs)
    log(
      `${second} against ${first}: ${gains.map(percent).join(', ')} less time a frame, the middle ` +
        `${percent(middle)}; ${won ? 'a gain' : 'no gain'}${equal ? ', equal within 7 %' : ''}`,
    )
  } finally {
    await browser.close()
    await served.close()
  }
}

if (import.meta.main) await main()
