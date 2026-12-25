// The end of the run with the real Emerald in Showdown's battle room (#248): Blue forfeits, the game
// tells the end, "Close the game" takes the frame down; a second battle from the kept file up to its
// first pick; and then the same page in a tab of its own on a third battle, whose game plays in a
// worker, so that the sound's counts of both ways stand beside each other.
import type { Page } from '@playwright/test'

import { look } from '../e2e/live-emerald-keys.ts'
import { seen } from '../e2e/live-room-seen.ts'
import type { Tabs } from '../e2e/live-tabs.ts'
import { EMERALD_LIVE_PATH } from '../src/web/practice/live-names.ts'
import { linkLine } from './gen5-live-practice-steps.ts'
import { ENDED } from './gen5-live-practice-verdict.ts'
import { pause } from './gen5-live-waits.ts'
import { runFormat } from './live-emerald-practice-options.ts'
import { joinPage } from './live-emerald-practice-steps.ts'
import { EmeraldWatch, type PageMenu } from './live-emerald-practice-watch.ts'
import {
  type Battle,
  checkLoads,
  type EmeraldRun,
  firstMenu,
  friendOf,
  pressPlay,
  shot,
} from './live-emerald-room-battle.ts'
import { figureLine, figuresOf } from './live-emerald-room-checks.ts'
import { listenFor } from './live-emerald-room-game.ts'
import { asksForFile, waitFor } from './live-room-game.ts'
import { challengeAgain, viewFaults } from './live-room-view.ts'

const END_MS = 8 * 60_000
const CLOSE = 'Close the game'
export const LISTEN_MS = 60_000
/** Before the listening, so that the sound a click opened plays. */
export const SETTLE_MS = 3_000

/** Blue forfeits; the game tells the end, and the player closes it. */
export async function endBattle({ run, room, game, keys, friend, before }: Battle): Promise<void> {
  const { red, report } = run
  await friend.forfeit()
  const phase = async () => (await look(keys)).progress.phase === 'ended'
  await waitFor("the battle's end in the game", phase, END_MS)
  const line = await linkLine(game)
  report.check('end', ENDED.test(line), `the page says "${line}"`)
  const back = game.locator('#room-back')
  await waitFor(CLOSE, async () => (await back.textContent()) === CLOSE)
  await shot(run, 'end')
  await back.click()
  await waitFor('the close of the game', async () => (await red.locator('#irv-room').count()) === 0)
  const faults = viewFaults(before.view, await seen({ s: red, room }))
  report.check('close', faults.length === 0, faults.join('; ') || 'the scene at its place')
  await shot(run, 'closed')
}

/** A further challenge of the two windows with the run's team, up to both players' leads. */
function again({ red, blue, options, picks }: EmeraldRun, last: string): Promise<string> {
  const blueTeam = picks.foeTeamOf(options.format)
  const windows = { red, blue, client: options.client, blueTeam }
  return challengeAgain(
    windows,
    picks.teamOf(options.format),
    last,
    runFormat(options.format).leads,
  )
}

/** A second battle up to its first pick: the press starts the game from the kept file. */
export async function secondBattle(
  run: EmeraldRun,
  last: string,
  pick: (battle: Battle, menu: PageMenu) => Promise<boolean>,
): Promise<Battle> {
  const room = await again(run, last)
  const pressed = Date.now()
  const battle = await pressPlay(run, room)
  const menu = await firstMenu(battle, pressed, false)
  checkLoads(battle)
  await shot(run, 'second-first-menu')
  const found = await pick(battle, menu)
  const asked = await asksForFile(battle.game)
  const saw = `${asked ? 'asked for the file' : 'no question'}, its pick ${found ? 'found' : 'not found'}`
  run.report.check('second', !asked && found, `${room}: ${saw}`)
  return battle
}

/** Waits for the first menu of the page in a tab of its own. */
async function tabMenu(tab: Page): Promise<void> {
  const watch = new EmeraldWatch()
  await waitFor("the tab's first menu", async () => watch.look(await look(tab), Date.now()), END_MS)
}

/** The page in a tab of its own on the battle `room`: its counts, then the battle's end. */
async function inTab(run: EmeraldRun, tabs: Tabs, url: string, room: string): Promise<void> {
  const tab = await tabs.open(url)
  try {
    await joinPage(tab)
    await tabMenu(tab)
    await tab.locator('#screen').click()
    await pause(SETTLE_MS)
    run.report.note(figureLine('worker', figuresOf(await listenFor(tab, LISTEN_MS))))
    await friendOf(run, room).forfeit()
    const ended = async () => (await look(tab)).progress.phase === 'ended'
    await waitFor("the battle's end in the tab", ended, END_MS)
    await waitFor('the emptied store', () =>
      Promise.resolve(run.picks.storedIn(tabs.store).keys.length === 0),
    )
  } finally {
    await tab.close()
  }
}

/** The counts of the worker's way, beside those of the frame's: a third battle whose page is a tab
 * of its own. A fault there is a note: it judges nothing of the room. */
export async function workerWay(run: EmeraldRun, tabs: Tabs, page: string, last: string) {
  try {
    const room = await again(run, last)
    await inTab(run, tabs, `${page}${EMERALD_LIVE_PATH}`, room)
  } catch (error) {
    run.report.note(`no counts of the worker's way: ${String(error).split('\n')[0] ?? ''}`)
  }
}
