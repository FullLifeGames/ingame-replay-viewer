// The real Black 2 in Showdown's battle room (#247): one browser with two windows from the start
// page, Red with the add-on and Blue without, in Showdown's own client on the local server. Red
// challenges Blue to Gen 5 OU, both pick a lead, Red presses "Play in Black 2" and picks the game
// file, and the game plays in the room's frame. The scenes (gen5-room-plan.ts): a move by taps with
// the window and the views changed around it, a pick on Showdown that a switch by taps replaces, a
// move by the keys, a pick on Showdown that stands, and a Cancel on Showdown. Then Blue forfeits, Red
// closes the game, and a second battle starts from the kept file. Every pick is read in the battle's
// log in Blue's window. The report (gen5-room-report.ts) names each check; a miss gives exit 1.
//
// With `--pace` it plays no scene and compares the game's pace in the frame with a tab of its own
// (gen5-room-pace.ts). `--ratio 2` is a screen of two device pixels per CSS pixel, in Chromium.
//
// Our page stands at gen5.localhost, Showdown at 127.0.0.1: two sites, as on Showdown's own address.
// Firefox needs a window and draws in software, and has no sound device on the build machine, so
// `sound` gets no verdict there; Chromium runs without a window (gen5-room-browser.ts). It needs the
// built Showdown client (scripts/live-client.ts --fetch), about 3 GB of free memory and the ports of
// e2e/live-room-stack.ts. The pictures go to `--frames`, never into the tracked tree (ADR 0002).
// Usage: GEN5_DUMP=<path> [LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a -s "-screen 0 1700x1000x24"]
//        node scripts/gen5-room-run.ts [--browser firefox|chromium] [--client old|new] [--turns 5]
//        [--seed 7] [--frames <dir>] [--minutes 45] [--ratio 1] [--pace]
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { runnerImport } from 'vite'

import {
  countLoads,
  framePage,
  type RoomStack,
  startRoomStack,
  stopRoomStack,
} from '../e2e/live-room-stack.ts'
import { battle, bothWindows, onePc } from '../e2e/live-room-windows.ts'
import type { Tabs } from '../e2e/live-tabs.ts'
import { readNumbers } from './gen5-moment-session.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { RequestLog } from './gen5-requests.ts'
import {
  atFault,
  checkLoads,
  firstMenu,
  listen,
  type RoomBattle,
  type RoomRun,
  startGame,
} from './gen5-room-battle.ts'
import { DESKTOP, startBrowser } from './gen5-room-browser.ts'
import { endBattle, secondBattle } from './gen5-room-end.ts'
import { watchMemory } from './gen5-room-memory.ts'
import { roomOptions, type RoomOptions } from './gen5-room-options.ts'
import { comparePace } from './gen5-room-pace.ts'
import type * as RoomPicks from './gen5-room-picks.ts'
import { RoomReport, wantedChecks } from './gen5-room-report.ts'
import { playScenes } from './gen5-room-scenes.ts'
import { roomShots } from './gen5-room-shots.ts'
import { PAGE_HOST } from './gen5-shot-browser.ts'
import { unexpectedRefusals } from './live-refused.ts'
import { watchdog } from './live-run-end.ts'
import { LIVE_FOLDERS } from './live-serve.ts'
import type * as LiveTeams from './live-teams.ts'

/** A module that imports without extensions, through Vite's module runner. */
async function loaded<T>(file: string): Promise<T> {
  const path = join(GEN5_PATHS.repo, 'scripts', file)
  return (await runnerImport<T>(path, { configFile: false, logLevel: 'silent' })).module
}

/** The game file under a name of ours, so that its own reaches neither a page nor a log. */
function namedDump(dump: string): { path: string; remove: () => void } {
  const folder = mkdtempSync(join(tmpdir(), 'irv-room-'))
  const path = join(folder, 'black2.nds')
  symlinkSync(resolve(dump), path)
  return {
    path,
    remove: () => {
      rmSync(folder, { recursive: true })
    },
  }
}

/** The run's scenes in the first battle, its end, and the second battle's start. */
async function play(run: RoomRun, first: RoomBattle, team: LiveTeams.PackedTeam): Promise<void> {
  const pages = run.red.context().pages().length
  const { open, took } = await firstMenu(first)
  const same = run.red.context().pages().length === pages
  run.report.check('menu', same, `${took} after the press${same ? '' : ', with another tab open'}`)
  await run.shots.red('first-menu')
  await listen(first)
  await run.shots.both('both-windows')
  await playScenes(first, open)
  checkLoads(first, 'after the last turn')
  const { checked, same: alike } = first.ctx.parties
  run.report.check(
    'parties',
    checked > 0 && alike === checked,
    `${String(alike)} of ${String(checked)} menus`,
  )
  await endBattle(first)
  await secondBattle(run, team, first.room)
}

/** The pace comparison at the first battle's first menu. */
async function pace(run: RoomRun, first: RoomBattle, tabs: Tabs, page: string): Promise<void> {
  const { took } = await firstMenu(first)
  run.report.check('menu', true, `${took} after the press`)
  await comparePace(first, tabs, page)
}

/** Every request to our page's server, held to the rules of the Gen 5 runs. */
function watchPage(tabs: Tabs, page: string): RequestLog {
  const requests = new RequestLog(true, page)
  tabs.context.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(`${page}/`)) return
    const bodyBytes = request.postDataBuffer()?.length
    requests.seen({ method: request.method(), url, bodyBytes })
  })
  return requests
}

/** What the windows threw, asked for and left behind. */
function checkOutside(
  report: RoomReport,
  { live }: RoomStack,
  { tabs, errors }: Awaited<ReturnType<typeof onePc>>,
  requests: RequestLog,
): void {
  const thrown = [...errors, ...tabs.errors]
  report.check('errors', thrown.length === 0, thrown.join('; ') || 'none')
  const asked = [...tabs.aborted, ...unexpectedRefusals(live.showdown.refused())]
  const refused = asked.length === 0 ? '' : `; refused: ${asked.join(', ')}`
  report.check(
    'requests',
    asked.length === 0 && !requests.failed,
    `${requests.summary()}${refused}`,
  )
  const left = [...tabs.store.keys()]
  report.check('store', left.length === 0, left.join(', ') || 'empty')
}

/** The browser's part: both windows, the first battle, then the scenes or the pace. */
async function inBrowser(
  options: RoomOptions,
  stack: RoomStack,
  { deadline, dump }: { deadline: number; dump: string },
): Promise<number> {
  const module = await loaded<typeof RoomPicks>('gen5-room-picks.ts')
  const [team] = (await loaded<typeof LiveTeams>('live-teams.ts')).packedTeams()
  if (team === undefined) throw new Error('gen5-room-run: no sample team')
  const report = new RoomReport(log)
  const { browser, context, setSize } = await startBrowser(options)
  const memory = watchMemory()
  try {
    const pc = await onePc(stack, browser, options.client, context)
    const { tabs, errors } = pc
    const requests = watchPage(tabs, stack.page)
    const loads = countLoads(tabs.context, framePage(stack.page))
    const { start, red, blue } = await bothWindows(tabs, setSize)
    await start.close()
    for (const window of [red, blue]) {
      window.on('crash', () => errors.push('a window crashed'))
      await setSize(window, DESKTOP)
    }
    await battle(options.client, red, blue, team)
    await red.bringToFront()
    const shots = roomShots({ red, blue, setSize, folder: options.frames })
    const prng = module.practicePrng(options.seed)
    const windows = { red, blue, setSize, shots, loads }
    const run: RoomRun = {
      options,
      report,
      module,
      numbers: readNumbers(),
      prng,
      ...windows,
      deadline,
      dump,
    }
    let first: RoomBattle | undefined
    try {
      first = await startGame(run, new URL(red.url()).pathname.slice(1), true)
      if (options.pace) await pace(run, first, tabs, stack.page)
      else await play(run, first, team)
    } catch (error) {
      report.misses.push(String(error))
      if (first !== undefined) await atFault(first)
    }
    checkOutside(report, stack, pc, requests)
  } finally {
    report.note(memory.stop())
    await browser.close()
  }
  return report.end(options.pace ? ['menu', 'errors', 'requests'] : wantedChecks(options.turns))
}

async function main(): Promise<void> {
  const options = roomOptions(process.argv.slice(2))
  const given = process.env.GEN5_DUMP
  if (!given) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  const deadline = Date.now() + options.minutes * 60_000
  log(`gen5-room-run: ${JSON.stringify({ ...options, frames: undefined })}; ${sampleLine()}`)
  const stack = await startRoomStack({ folder: LIVE_FOLDERS.run, host: PAGE_HOST })
  watchdog('gen5-room-run', stack.live, deadline)
  const dump = namedDump(given)
  try {
    if (stack.live.client === undefined)
      throw new Error("gen5-room-run: Showdown's client did not start; see the line above")
    process.exitCode = await inBrowser(options, stack, { deadline, dump: dump.path })
  } finally {
    dump.remove()
    await stopRoomStack(stack)
  }
  log(sampleLine())
  process.exit()
}

if (import.meta.main) await main()
