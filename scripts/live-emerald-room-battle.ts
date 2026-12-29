// A battle of the run with the real Emerald in Showdown's battle room (#248): the challenge of the
// two windows, the press of "Play in Emerald", the game file at the prompt, and each menu of the
// game after it. The game's battle comes from the frame's own `irvAddon`, and Blue, who knows
// nothing of our page, clicks Showdown's buttons and gives the server's log.
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import { look } from '../e2e/live-emerald-keys.ts'
import { seen, type Seen } from '../e2e/live-room-seen.ts'
import { leads, type SetSize } from '../e2e/live-room-windows.ts'
import { battleRoom } from './gen5-live-practice-client.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import type * as Picks from './live-emerald-practice-picks.ts'
import { runFormat, type RunOptions } from './live-emerald-practice-options.ts'
import { type PageMenu, EmeraldWatch } from './live-emerald-practice-watch.ts'
import type { EmeraldCheck } from './live-emerald-room-checks.ts'
import { keysPage, longestGap, readLines, startGap } from './live-emerald-room-game.ts'
import { type Friend, friendIn } from './live-room-friend.ts'
import {
  asksForFile,
  checkBoxes,
  failedNote,
  refreshStore,
  type RoomGame,
  roomGame,
  waitFor,
} from './live-room-game.ts'
import type { ReportOf } from './live-room-report.ts'
import { challenge } from './live-room-view.ts'
import type { PackedTeam } from './live-teams.ts'
import type { TurnTimes } from './live-turn-times.ts'

const LOOK_MS = 250
const MENU_MS = 10 * 60_000
/** What the whole run holds. */
export interface EmeraldRun {
  readonly options: RunOptions
  readonly report: ReportOf<EmeraldCheck>
  readonly picks: typeof Picks
  readonly red: Page
  readonly blue: Page
  readonly setSize: SetSize
  /** How often a frame loaded our page so far. */
  readonly loads: () => number
  readonly deadline: number
  /** The path of the game file, under a name of the run's own. */
  readonly dump: string
  /** Every line that a frame showed. */
  readonly lines: Set<string>
  /** By the run's seed: the near side's picks and Blue's. */
  readonly random: () => number
  /** The seconds of the first battle's turns. */
  readonly times: TurnTimes
}

/** What one battle holds. */
export interface Battle {
  readonly run: EmeraldRun
  readonly room: string
  readonly game: RoomGame
  /** The frame as the page that takes the keys. */
  readonly keys: Page
  readonly friend: Friend
  readonly watch: EmeraldWatch
  /** The species of the near party's slots, asked at each menu. */
  readonly party: ReturnType<typeof Picks.partyOf>
  readonly store: Map<string, unknown>
  /** Showdown's view and the count of loads before the press. */
  readonly before: { readonly view: Seen; readonly loads: number }
}

let shots = 0

/** A picture of your window into the run's folder, out of the tracked tree (ADR 0002); the file's
 * field is masked. A picture that fails costs the run nothing but the picture. */
export async function shot({ red, options }: EmeraldRun, name: string): Promise<void> {
  shots += 1
  const path = join(options.frames, `${String(shots).padStart(2, '0')}-${name}.png`)
  const mask = [red.frameLocator('#irv-room iframe').locator('#dump')]
  await red.screenshot({ path, mask, timeout: 30_000 }).catch((error: unknown) => {
    log(`no picture ${name}: ${String(error).split('\n')[0] ?? ''}`)
  })
}

/** Blue in the battle `room`, who picks by the run's seed, or by default in a double. */
export const friendOf = ({ options, blue, random }: EmeraldRun, room: string): Friend =>
  friendIn(options.client, blue, room, {
    random: (below) => Math.floor(random() * below),
    double: runFormat(options.format).doubles,
  })

/** Red challenges Blue to the run's format, and both stand at Team Preview; Blue takes `own`, or
 * the format's team of the runs. */
export async function challengeFirst(
  { red, blue, options, picks }: EmeraldRun,
  own?: PackedTeam,
): Promise<string> {
  const team = picks.teamOf(options.format)
  const blueTeam = own ?? picks.foeTeamOf(options.format)
  await challenge({ red, blue, client: options.client, blueTeam }, team)
  for (const window of [red, blue]) await window.waitForURL(battleRoom(team.format))
  return new URL(red.url()).pathname.slice(1)
}

/** The press of "Play in Emerald" in the battle `room`, up to the frame whose page has its port. */
export async function pressPlay(run: EmeraldRun, room: string): Promise<Battle> {
  const { red, report } = run
  const button = red.locator('#irv-play')
  await button.waitFor({ timeout: 60_000 })
  await waitFor('the button', async () => (await button.textContent()) === 'Play in Emerald')
  await shot(run, 'button')
  const before = { view: await seen({ s: red, room }), loads: run.loads() }
  await startGap(red)
  const tabs = red.context().pages().length
  await button.click()
  const game = await roomGame(red)
  await waitFor("the room's page with its port", () => game.locator('#room-back').isEnabled())
  const same = red.context().pages().length === tabs
  if (!same) report.check('menu', false, 'the press opened another tab')
  const friend = friendOf(run, room)
  const keys = keysPage(red, game.frame)
  const watch = new EmeraldWatch()
  const party = run.picks.partyOf(run.options.format)
  return { run, room, game, keys, friend, watch, party, store: new Map(), before }
}

/** Hands the prompt the game file. */
export async function pickFile({ run, game }: Battle): Promise<void> {
  await waitFor('the prompt for the game file', () => asksForFile(game))
  await shot(run, 'prompt')
  await game.frame.setInputFiles('#dump', run.dump)
}

/** Waits for the game's next menu, or the battle's end; Blue sends a Pokémon in when asked. With
 * `asks` false the frame must not ask for the game file. */
export async function nextMenu(battle: Battle, asks = true): Promise<PageMenu | 'ended'> {
  const { run, game, keys, friend, watch, store } = battle
  const until = Date.now() + MENU_MS
  for (;;) {
    await readLines(game.frame, run.lines)
    const failed = await failedNote(game)
    if (failed !== undefined) throw new Error(`the page says: ${failed}`)
    if (!asks && (await asksForFile(game))) throw new Error('the page asks for the game file')
    const found = watch.look(await look(keys), Date.now())
    if (found === 'ended') return found
    if (found !== undefined) {
      await checkBoxes(run.red, run.report.misses, `menu ${String(found.number)}`)
      return found
    }
    await friend.sendIn()
    await refreshStore(game, store)
    if (Date.now() > Math.min(until, run.deadline)) throw new Error('no menu came in time')
    await pause(LOOK_MS)
  }
}

/** Picks the leads where `lead` says so, then waits for the first menu; the press of the button
 * was at `pressed`. */
export async function firstMenu(battle: Battle, pressed: number, lead: boolean): Promise<PageMenu> {
  const { run, game } = battle
  if (lead) {
    const { client, format } = run.options
    const places = runFormat(format).leads
    await leads(client, [run.red, run.blue], { format, places })
  }
  const menu = await nextMenu(battle, lead)
  if (menu === 'ended') throw new Error('the battle ended before its first menu')
  const took = ((Date.now() - pressed) / 1000).toFixed(1)
  run.report.note(`${battle.room}: the first menu ${took} s after the press`)
  const gap = await longestGap(run.red)
  run.report.note(`${battle.room}: Showdown's page stood still for ${String(gap)} ms at most`)
  await readLines(game.frame, run.lines)
  return menu
}

/** The frame loads its page once per battle. */
export function checkLoads({ run, room, before }: Battle): void {
  const loads = run.loads() - before.loads
  run.report.check('loads', loads === 1, `${room}: ${String(loads)} loads`)
}
