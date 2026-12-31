// The run with the real Emerald in Showdown's battle room (#248), `npm run live:emerald -- --room`:
// one browser with two windows from the start page, yours with the add-on and your friend's
// without, in Showdown's own client on the local server. Red challenges Blue to Gen 9 OU, presses
// "Play in Emerald" at Team Preview and picks the game file. The game's first menu is measured over
// a minute at 1x, then come the turns (live-emerald-room-turns.ts), the end, a second battle from
// the kept file and, for the sound's counts of the worker's way, the page in a tab of its own
// (live-emerald-room-end.ts). The report names each check; a miss gives exit 1.
//
// With --whole the run is one battle instead, played at random by both sides until it has a winner
// (live-emerald-room-whole-turns.ts, #258).
//
// With --reload <turn> it looks at the larger picture at the first menu
// (live-emerald-room-large.ts, #268). Then it is one battle with a reload of Red's Showdown tab at
// that turn's menu (live-emerald-room-reload.ts, #260), with --picked after a pick on Showdown that
// Blue leaves standing (live-emerald-room-picked.ts, #270). With --held it is one battle that
// stands at held knock-outs (live-emerald-room-held.ts, #265).
//
// With --https the proxy of the runs stands before Showdown's client and our page. Firefox runs
// with a window, under `xvfb-run` and `LIBGL_ALWAYS_SOFTWARE=1`; its sound is judged where the
// machine gives it a sound output. The pictures and the report (report.txt) go to --frames, out of
// the tracked tree (ADR 0002).
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Browser, BrowserContextOptions } from '@playwright/test'

import { countLoads } from '../e2e/live-room-stack.ts'
import { bothWindows, onePc } from '../e2e/live-room-windows.ts'
import type { Tabs } from '../e2e/live-tabs.ts'
import { DUMP } from '../e2e/wasm-hook.ts'
import { EMERALD_LIVE_PATH } from '../src/web/practice/live-names.ts'
import { ROOM_QUERY } from '../src/web/live/room-port.ts'
import { log, sampleLine } from './gen5-page.ts'
import { runFormat, type RunOptions, type RoomWay } from './live-emerald-practice-options.ts'
import { loadPicks } from './live-emerald-practice-steps.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import {
  type Battle,
  challengeFirst,
  checkLoads,
  type EmeraldRun,
  firstMenu,
  pickFile,
  pressPlay,
  shot,
} from './live-emerald-room-battle.ts'
import {
  EMERALD_CHECKS,
  type EmeraldCheck,
  figureLine,
  figuresOf,
  HELD_RUN,
  PICKED_RUN,
  RELOAD_RUN,
  soundVerdict,
  tabLines,
  wantedChecks,
  wholeChecks,
} from './live-emerald-room-checks.ts'
import {
  endBattle,
  LISTEN_MS,
  secondBattle,
  SETTLE_MS,
  workerWay,
} from './live-emerald-room-end.ts'
import { HELD_FOE, playHeld } from './live-emerald-room-held.ts'
import { checkLarger } from './live-emerald-room-large.ts'
import { playReload } from './live-emerald-room-reload.ts'
import { DOUBLE_TURNS } from './live-emerald-room-double.ts'
import { listenFor } from './live-emerald-room-game.ts'
import { type EmeraldStack, servedAddon, startEmeraldStack } from './live-emerald-room-stack.ts'
import { playTurns, SINGLE_TURNS, type TurnsWay } from './live-emerald-room-turns.ts'
import { playWhole } from './live-emerald-room-whole-turns.ts'
import { pause } from './gen5-live-waits.ts'
import { DESKTOP, startBrowser } from './live-room-browser.ts'
import { watchMemory } from './live-room-memory.ts'
import { checkOutside, namedDump, watchPage } from './live-room-outside.ts'
import { ReportOf } from './live-room-report.ts'
import { configHash, watchdog } from './live-run-end.ts'
import type { PackedTeam } from './live-teams.ts'
import { TurnTimes } from './live-turn-times.ts'

const NAME = 'live-emerald-room'

const turnsOf = ({ options }: EmeraldRun): TurnsWay =>
  runFormat(options.format).doubles ? DOUBLE_TURNS : SINGLE_TURNS

/** The sound and the frame's rate at the first menu, over a minute at 1x. */
async function listen(battle: Battle, https: boolean): Promise<void> {
  const { run, game, keys } = battle
  // A press on the game is the one the sound may wait for; its sentence then covers the canvas.
  await game.locator('#stage').click()
  await pause(SETTLE_MS)
  const figures = figuresOf(await listenFor(keys, LISTEN_MS))
  run.report.note(figureLine('own thread', figures))
  const verdict = soundVerdict(figures)
  if ('open' in verdict) run.report.open('sound', verdict.open)
  else run.report.check('sound', verdict.faults.length === 0, verdict.faults.join('; ') || 'fine')
  if (!https) return
  const secure = await game.evaluate(
    () => (globalThis as unknown as { isSecureContext: boolean }).isSecureContext,
  )
  const button = await game.locator('#room-sound').isEnabled()
  const saw = `secure context ${String(secure)}, ${figures.silence ?? 'with sound'}, the sound button ${button ? 'on offer' : 'off'}`
  run.report.check('secure', secure && button && figures.silence === undefined, saw)
}

/** The first battle: the press at Team Preview, the file, the leads, the listening, the turns and
 * the end; gives its room. */
async function firstBattle(run: EmeraldRun, https: boolean): Promise<string> {
  const room = await challengeFirst(run)
  const pressed = Date.now()
  const battle = await pressPlay(run, room)
  try {
    await pickFile(battle)
    const menu = await firstMenu(battle, pressed, true)
    run.report.check('menu', true, `${room}: one press`)
    await shot(run, 'first-menu')
    await listen(battle, https)
    await playTurns(battle, menu, turnsOf(run))
    run.report.note(run.times.line() ?? 'seconds a turn: no two turns in a row')
    checkLoads(battle)
    await endBattle(battle)
  } catch (error) {
    await atFault(battle)
    throw error
  }
  return room
}

/** One battle from the press to the end that `play` gives it: its winner, both sides at random
 * (#258), or a reload of Red's Showdown tab and the turns after it (#260). */
async function oneBattle(
  run: EmeraldRun,
  play: (battle: Battle, menu: PageMenu) => Promise<void>,
  foe?: PackedTeam,
): Promise<void> {
  const room = await challengeFirst(run, foe)
  const pressed = Date.now()
  const battle = await pressPlay(run, room)
  try {
    await pickFile(battle)
    const menu = await firstMenu(battle, pressed, true)
    run.report.check('menu', true, `${room}: one press`)
    await shot(run, 'first-menu')
    checkLoads(battle)
    await play(battle, menu)
  } catch (error) {
    await atFault(battle)
    throw error
  }
}

/** The second battle up to its first pick; then its end, so that the next has no frame. */
async function lastBattle(run: EmeraldRun, last: string): Promise<string> {
  const way = turnsOf(run)
  const pick = (battle: Battle, menu: PageMenu) => way.key(battle, menu, way.plan[0] ?? way.forced)
  const battle = await secondBattle(run, last, pick)
  await endBattle(battle)
  return battle.room
}

/** What stood in the windows at the fault. */
async function atFault({ run, game }: Battle): Promise<void> {
  await shot(run, 'fault')
  const text = await game.locator('body').innerText().catch(String)
  log(`at the fault the frame read: ${text.slice(0, 600)}`)
}

interface Start {
  readonly options: RunOptions
  readonly way: RoomWay
  readonly stack: EmeraldStack
  readonly deadline: number
}

/** Both windows of one PC, at the desktop's size, and what the run holds. */
async function openRun(
  { options, stack, deadline }: Start,
  report: ReportOf<EmeraldCheck>,
  { tabs }: { tabs: Tabs },
  setSize: EmeraldRun['setSize'],
) {
  const loads = countLoads(tabs.context, `${stack.page}${EMERALD_LIVE_PATH}?${ROOM_QUERY}`)
  const { start, red, blue } = await bothWindows(tabs, setSize, stack.at)
  await start.close()
  for (const window of [red, blue]) await setSize(window, DESKTOP)
  await red.bringToFront()
  const picks = await loadPicks()
  const dump = namedDump(DUMP, 'emerald.gba')
  const run: EmeraldRun = {
    options,
    report,
    picks,
    random: picks.runRandom(options.seed),
    times: new TurnTimes(),
    red,
    blue,
    setSize,
    loads,
    deadline,
    dump: dump.path,
    lines: new Set(),
  }
  return { run, remove: dump.remove }
}

/** The battles of the run; a step that throws is a miss by its words. */
async function battles(run: EmeraldRun, tabs: Tabs, { way, stack }: Start): Promise<void> {
  try {
    const { whole, reload, held } = way
    if (held === true) await oneBattle(run, playHeld, HELD_FOE)
    else if (whole === true) await oneBattle(run, playWhole)
    else if (reload !== undefined) {
      const at = { turn: reload, picked: way.picked === true }
      await oneBattle(run, async (battle, menu) => {
        await checkLarger(battle)
        await playReload(battle, menu, at, turnsOf(run))
      })
    } else {
      const first = await firstBattle(run, way.https)
      const second = await lastBattle(run, first)
      await workerWay(run, tabs, stack.page, second)
    }
  } catch (error) {
    run.report.misses.push(String(error))
  }
  const named = tabLines(run.lines)
  run.report.check('words', run.lines.size > 0 && named.length === 0, named.join(' | ') || 'none')
}

/** The browser's part: the windows, the battles and what stands around them. */
async function inBrowser(start: Start, report: ReportOf<EmeraldCheck>): Promise<void> {
  const { browser, context, setSize } = await startBrowser({ browser: start.way.browser, ratio: 1 })
  const memory = watchMemory()
  try {
    await windowsIn(start, report, { browser, context, setSize })
  } finally {
    report.note(memory.stop())
    await browser.close()
  }
}

async function windowsIn(
  start: Start,
  report: ReportOf<EmeraldCheck>,
  {
    browser,
    context,
    setSize,
  }: { browser: Browser; context: BrowserContextOptions; setSize: EmeraldRun['setSize'] },
): Promise<void> {
  const { way, stack, options } = start
  const script = await servedAddon(browser, stack)
  const own = { ...context, ignoreHTTPSErrors: way.https }
  const pc = await onePc({ page: stack.page, script, at: stack.at }, browser, options.client, own)
  const requests = watchPage(pc.tabs, stack.page)
  const { run, remove } = await openRun(start, report, pc, setSize)
  try {
    for (const window of [run.red, run.blue])
      window.on('crash', () => pc.errors.push('a window crashed'))
    await battles(run, pc.tabs, start)
    checkOutside(report, stack, pc, requests)
  } finally {
    remove()
  }
}

/** What the report must hold of the run. */
function checksOf({ format }: RunOptions, { https, whole, reload, held, picked }: RoomWay) {
  const offers = runFormat(format)
  if (held === true) return HELD_RUN
  if (whole === true) return wholeChecks(offers.gimmicks)
  if (reload === undefined) return wantedChecks(https, offers.doubles, offers)
  return picked === true ? PICKED_RUN : RELOAD_RUN
}

/** Plays the run in the battle room; the exit code. */
export async function runRoom(options: RunOptions, way: RoomWay): Promise<number> {
  const deadline = Date.now() + options.minutes * 60_000
  log(
    `${NAME}: ${options.format}, ${way.browser}, client ${options.client}, https ${String(way.https)}; ${sampleLine()}`,
  )
  const before = configHash()
  const lines: string[] = []
  const report = new ReportOf(EMERALD_CHECKS, (line) => {
    lines.push(line)
    log(line)
  })
  const stack = await startEmeraldStack(options.seed, way.https)
  watchdog(NAME, stack.live, deadline)
  try {
    if (stack.live.client === undefined) throw new Error("Showdown's client did not start")
    await inBrowser({ options, way, stack, deadline }, report)
  } catch (error) {
    report.misses.push(String(error))
  } finally {
    await stack.stop()
  }
  if (configHash() !== before) report.misses.push('the fetched checkout’s config changed')
  log(sampleLine())
  const code = report.end(checksOf(options, way))
  writeFileSync(join(options.frames, 'report.txt'), `${lines.join('\n')}\n`)
  return code
}
