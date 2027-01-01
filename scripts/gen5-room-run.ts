// The real Black 2 in Showdown's battle room (#247, #257): one browser with two windows from the
// start page, Red with the add-on and Blue without, in Showdown's own client on the local server.
// Red challenges Blue to Gen 5 OU or Gen 5 Doubles OU, both pick a lead, Red presses "Play in
// Black 2" and picks the game file, and the game plays in the room's frame.
//
// With `--view top`, the default, the game shows its top screen alone and the player picks on
// Showdown's buttons (gen5-room-top.ts). With `--view both` the run presses "Both screens" and
// "Stacked", and plays the picks in the game (gen5-room-scenes.ts): a move by taps with the window
// and the views changed around it, a pick on Showdown that a switch by taps replaces, a move by
// the keys, a pick on Showdown that stands, and a Cancel on Showdown.
//
// Then Blue forfeits, Red closes the game, and a second battle starts from the kept file in the
// view the first was left in; a double's run ends with the first. Every pick is read in the
// battle's log in Blue's window. The report (gen5-room-report.ts) names each check; a miss gives
// exit 1.
//
// With `--reload <turn>` it plays up to that turn's menu, reloads Red's Showdown tab and presses
// the button again (#260, gen5-room-reload.ts), in place of the scenes and the second battle.
//
// With `--format gen5randombattle` the battle is Gen 5's Random Battle (#269), which has no Team
// Preview: with `--whole` it plays to its winner, the player in the game and Blue by commands
// (gen5-room-whole.ts), and with `--reload` it goes as above. Both check the foe's Pokémon at each
// menu (gen5-room-foes.ts).
//
// With `--held` Blue's team stands at level 1. Red's first pick knocks out its lead, Blue holds its
// own until the line says the wait, and the run ends after the next menu (#267, gen5-room-held.ts).
//
// With `--low` it plays in a low window of Showdown's (#270, gen5-room-low.ts): with the new client
// the window grows while a turn plays, then a pick on Showdown stands through a reload and the
// press; with the old client both screens show and the player picks in the game.
//
// With `--large` it plays no turn and judges the larger frame at the first menu: the picture's
// blocks, and at a pixel ratio of 1 the speed of both sizes (#268, gen5-room-large.ts).
//
// With `--scenery` it plays the sceneries and the picture walk (#273, gen5-room-scenery.ts), a
// single with its own teams over two battles, or a double in one.
//
// With `--pace` it plays no scene and compares the game's pace in the frame with a tab of its own
// (gen5-room-pace.ts). `--ratio 2` is a screen of two device pixels per CSS pixel, in Chromium.
//
// Our page stands at gen5.localhost, Showdown at 127.0.0.1: two sites, as on Showdown's own address.
// Firefox needs a window, draws in software and needs a sound output, without which its core stands
// still at the first frames; Chromium runs without a window (live-room-browser.ts). The run needs
// the built Showdown client (scripts/live-client.ts --fetch), about 3 GB of free memory and the
// ports of e2e/live-room-stack.ts. The pictures go to `--frames`, never into the tracked tree
// (ADR 0002).
// Usage: GEN5_DUMP=<path> [LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a -s "-screen 0 1700x1000x24"]
//        node scripts/gen5-room-run.ts [--browser firefox|chromium] [--client old|new]
//        [--view top|both] [--format gen5ou|gen5doublesou|gen5randombattle]
//        [--turns 5, a double's 2] [--seed 7] [--frames <dir>] [--minutes 45] [--ratio 1] [--pace]
//        [--reload <turn>] [--held] [--whole] [--low] [--large] [--scenery]
import { join } from 'node:path'

import { runnerImport } from 'vite'

import {
  countLoads,
  framePage,
  type RoomStack,
  startRoomStack,
  stopRoomStack,
} from '../e2e/live-room-stack.ts'
import { battle, bothWindows, leads, onePc } from '../e2e/live-room-windows.ts'
import type { Tabs } from '../e2e/live-tabs.ts'
import { DOUBLES_FORMAT } from '../src/web/practice/live-names.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { readNumbers } from './gen5-moment-session.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import {
  atFault,
  checkLoads,
  firstMenu,
  listen,
  type RoomBattle,
  type RoomRun,
  startGame,
} from './gen5-room-battle.ts'
import { DESKTOP, startBrowser } from './live-room-browser.ts'
import { endBattle, secondBattle } from './gen5-room-end.ts'
import { foeTally, reportFoes } from './gen5-room-foes.ts'
import { HELD_FOE, playHeld } from './gen5-room-held.ts'
import { playLarge } from './gen5-room-large.ts'
import { playLow } from './gen5-room-low.ts'
import { watchMemory } from './live-room-memory.ts'
import { RANDOM_FORMAT, roomOptions, type RoomOptions } from './gen5-room-options.ts'
import { comparePace } from './gen5-room-pace.ts'
import { playReload } from './gen5-room-reload.ts'
import type * as RoomPicks from './gen5-room-picks.ts'
import { RoomReport, wantedChecks } from './gen5-room-report.ts'
import { playSceneries } from './gen5-room-scenery.ts'
import { playDouble, playSecond } from './gen5-room-scenery-second.ts'
import { SCENERY_TEAMS } from './gen5-room-scenery-teams.ts'
import { plantRow } from './gen5-room-scenery-watch.ts'
import { playScenes } from './gen5-room-scenes.ts'
import { roomShots } from './gen5-room-shots.ts'
import { playWhole } from './gen5-room-whole.ts'
import { playTop } from './gen5-room-top.ts'
import { setView, viewFault } from './gen5-room-views.ts'
import { PAGE_HOST } from './gen5-shot-browser.ts'
import { checkOutside, namedDump, watchPage } from './live-room-outside.ts'
import { challenge } from './live-room-view.ts'
import { watchdog } from './live-run-end.ts'
import { LIVE_FOLDERS } from './live-serve.ts'
import type * as LiveTeams from './live-teams.ts'

/** A module that imports without extensions, through Vite's module runner. */
async function loaded<T>(file: string): Promise<T> {
  const path = join(GEN5_PATHS.repo, 'scripts', file)
  return (await runnerImport<T>(path, { configFile: false, logLevel: 'silent' })).module
}

/** Presses "Both screens", in a room whose game shows its top screen alone. */
const showBoth = ({ game }: RoomBattle) =>
  game.locator('#room-view:has-text("Both screens")').click()

/** Both screens in a wide window: beside each other by default, then "Stacked" for the scenes in
 * the game. */
async function bothScreens(battle: RoomBattle): Promise<void> {
  const side = await viewFault(battle, 'side')
  await battle.run.shots.red('both-side-by-side')
  await setView(battle, 'stacked')
  const stacked = await viewFault(battle, 'stacked')
  const faults = [side, stacked].filter(Boolean)
  const saw = faults.join('; ') || 'beside, then stacked'
  battle.run.report.check('stands', faults.length === 0, saw)
}

/** The scenes of the view the run plays, from the first menu on. */
async function scenes(battle: RoomBattle, open: OpenMenu): Promise<void> {
  if (battle.run.options.view === 'top') {
    await playTop(battle, open)
    return
  }
  await bothScreens(battle)
  await playScenes(battle, open)
}

/** The run with the sceneries: a double's one battle, or a single's two. */
async function sceneries(first: RoomBattle, open: OpenMenu): Promise<void> {
  if (first.run.options.format === DOUBLES_FORMAT) {
    await playDouble(first, open)
    return
  }
  await playSceneries(first, open)
  await playSecond(first.run, first.room)
}

/** The runs that play in place of the scenes and the second battle; true where one of them ran. */
async function inPlace(first: RoomBattle, open: OpenMenu): Promise<boolean> {
  const { large, low, reload, scenery } = first.run.options
  if (large) await playLarge(first)
  else if (low) await playLow(first, open)
  else if (reload !== undefined) await playReload(first, open, reload)
  else if (scenery) await sceneries(first, open)
  return large || low || scenery || reload !== undefined
}

/** The run's scenes in the first battle, its end, and the second battle's start. */
async function play(run: RoomRun, first: RoomBattle, team: LiveTeams.PackedTeam): Promise<void> {
  const pages = run.red.context().pages().length
  // Before the first menu, so the page leaves that menu to the game and closes it only once turn 1
  // arrives (#262).
  const both = run.options.view === 'both' && run.options.reload === undefined
  if (both || run.options.whole) await showBoth(first)
  const { open, took } = await firstMenu(first)
  const same = run.red.context().pages().length === pages
  run.report.check('menu', same, `${took} after the press${same ? '' : ', with another tab open'}`)
  await run.shots.red('first-menu')
  await listen(first)
  if (await inPlace(first, open)) return
  await run.shots.both('both-windows')
  if (run.options.whole) {
    await setView(first, 'stacked')
    await playWhole(first, open)
    return
  }
  if (run.options.held) {
    await playHeld(first, open)
    return
  }
  await scenes(first, open)
  checkLoads(first, 'after the last turn')
  const { checked, same: alike } = first.ctx.parties
  run.report.check(
    'parties',
    checked > 0 && alike === checked,
    `${String(alike)} of ${String(checked)} menus`,
  )
  // What the second battle has to take over: not the view a browser starts with.
  await setView(first, 'stacked')
  await endBattle(first)
  if (run.options.format === DOUBLES_FORMAT) return
  await secondBattle(run, team, { room: first.room, view: 'stacked' })
}

/** The pace comparison at the first battle's first menu. */
async function pace(run: RoomRun, first: RoomBattle, tabs: Tabs, page: string): Promise<void> {
  const { took } = await firstMenu(first)
  run.report.check('menu', true, `${took} after the press`)
  // The comparison's figures are of both screens.
  await showBoth(first)
  await comparePace(first, tabs, page)
}

/** The teams of a run that plays its own turns in a single. */
function ownTeams({ held, scenery, format }: RoomOptions, team: LiveTeams.PackedTeam) {
  if (held) return { red: team, blue: HELD_FOE }
  return scenery && format !== DOUBLES_FORMAT ? SCENERY_TEAMS : undefined
}

/** The battle between the windows: both with `team`, or each with its own. A Random
 * Battle takes no team and asks for no lead. */
async function firstBattle(
  options: RoomOptions,
  { red, blue }: Pick<RoomRun, 'red' | 'blue'>,
  team: LiveTeams.PackedTeam,
): Promise<void> {
  const { client, format } = options
  if (format === RANDOM_FORMAT) {
    await battle(client, red, blue, { ...team, places: [] })
    return
  }
  const own = ownTeams(options, team)
  if (own !== undefined) {
    await challenge({ red, blue, client, blueTeam: own.blue }, own.red)
    await leads(client, [red, blue], { format: team.format })
    return
  }
  // The doubles team holds a Zoroark, and Showdown's clients ask a team with Illusion for the
  // order of all six.
  const places = team.format === DOUBLES_FORMAT ? [0, 1, 2, 3, 4, 5] : undefined
  await battle(client, red, blue, { ...team, places })
}

/** What a Random Battle's run counts, and what the run with the sceneries does at the prompt. */
const moreOf = ({ format, scenery }: RoomOptions): Pick<RoomRun, 'foes' | 'atPrompt'> => ({
  ...(format === RANDOM_FORMAT ? { foes: foeTally() } : {}),
  ...(scenery ? { atPrompt: plantRow } : {}),
})

/** The browser's part: both windows, the first battle, then the scenes or the pace. */
async function inBrowser(
  options: RoomOptions,
  stack: RoomStack,
  { deadline, dump }: { deadline: number; dump: string },
): Promise<number> {
  const module = await loaded<typeof RoomPicks>('gen5-room-picks.ts')
  const lists = await loaded<typeof LiveTeams>('live-teams.ts')
  const random = options.format === RANDOM_FORMAT
  const team = random
    ? lists.randomTeam(RANDOM_FORMAT)
    : lists.packedTeams().find(({ format }) => format === options.format)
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
    await firstBattle(options, { red, blue }, team)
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
      ownCore: stack.ownCore,
      ...moreOf(options),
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
    reportFoes(run)
    checkOutside(report, stack, pc, requests)
  } finally {
    report.note(memory.stop())
    await browser.close()
  }
  return report.end(options.pace ? ['menu', 'core', 'errors', 'requests'] : wantedChecks(options))
}

async function main(): Promise<void> {
  const options = roomOptions(process.argv.slice(2))
  const given = process.env.GEN5_DUMP
  if (!given) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  const deadline = Date.now() + options.minutes * 60_000
  log(`gen5-room-run: ${JSON.stringify({ ...options, frames: undefined })}; ${sampleLine()}`)
  const stack = await startRoomStack({ folder: LIVE_FOLDERS.run, host: PAGE_HOST })
  watchdog('gen5-room-run', stack.live, deadline)
  const dump = namedDump(given, 'black2.nds')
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
