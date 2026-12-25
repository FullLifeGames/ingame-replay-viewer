// The pace comparison of the run in Showdown's battle room (#247, `--pace`): the same game at the
// same first menu, in the room's frame and in a tab of its own on the same battle, one after the
// other three times. While one is measured the other is paused, so both have the machine alike. Each
// figure stands with the machine's load and the canvas, whose size the software renderer pays for.
import type { Page } from '@playwright/test'

import type { Tabs } from '../e2e/live-tabs.ts'
import { LIVE_PAGE_PATH } from '../src/web/practice/live-names.ts'
import { type GamePage, livePage } from './gen5-live-page.ts'
import { pause } from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { waitForStart } from './gen5-page.ts'
import { loadAverage } from './gen5-proc.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import { waitFor } from './gen5-room-game.ts'
import { RUN_VIEWPORT } from './gen5-shot-browser.ts'

const PASSES = 3
const SETTLE_MS = 8_000
const MEASURE_MS = 40_000
const MENU_MS = 12 * 60_000

const PLACES = ['tab', 'frame'] as const
const PACES = ['uncapped', 'normal'] as const

/** Frames a second of one measurement. */
export interface Figure {
  readonly place: (typeof PLACES)[number]
  readonly pace: (typeof PACES)[number]
  readonly fps: number
}

const middleOf = (list: readonly number[]): number => {
  const sorted = [...list].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/** One line per pace: every figure of each place, the middle one, and the frame's against the tab's. */
export function paceLines(figures: readonly Figure[]): string[] {
  return PACES.flatMap((pace) => {
    const of = (place: Figure['place']) =>
      figures.filter((one) => one.pace === pace && one.place === place).map(({ fps }) => fps)
    const [tab, frame] = [of('tab'), of('frame')]
    if (tab.length === 0 || frame.length === 0) return []
    const said = (list: readonly number[]) =>
      `${list.map((fps) => fps.toFixed(1)).join(', ')} (middle ${middleOf(list).toFixed(1)})`
    const share = Math.round((100 * middleOf(frame)) / Math.max(middleOf(tab), 0.1))
    return [
      `${pace}: tab ${said(tab)}; frame ${said(frame)}; the frame at ${String(share)} % of the tab`,
    ]
  })
}

interface PauseScope {
  EJS_emulator?: { pause(quiet: boolean): void; play(quiet: boolean): void }
}

/** Pauses the game, or plays it on, with EmulatorJS's own buttons left as they are. */
const setPaused = (p: GamePage, paused: boolean): Promise<void> =>
  p.evaluate((stop) => {
    const player = (globalThis as unknown as PauseScope).EJS_emulator
    if (stop) player?.pause(true)
    else player?.play(true)
  }, paused)

/** The canvas as the browser draws it. */
async function canvasOf(p: GamePage): Promise<string> {
  const box = await p.locator('#game canvas').first().boundingBox()
  return box === null ? 'no canvas' : `${box.width.toFixed(0)} x ${box.height.toFixed(0)}`
}

async function measured(p: GamePage): Promise<number> {
  const live = livePage(p)
  const [from, since] = [await live.frames(), Date.now()]
  await pause(MEASURE_MS)
  return ((await live.frames()) - from) / ((Date.now() - since) / 1000)
}

/** The live page in a tab of its own on the running battle, at the menu the frame stands at. */
async function gameInTab({ run }: RoomBattle, tabs: Tabs, page: string): Promise<Page> {
  const tab = await tabs.open(`${page}${LIVE_PAGE_PATH}`)
  await run.setSize(tab, RUN_VIEWPORT)
  await tab.locator('#join:not([disabled])').click({ timeout: 120_000 })
  await tab.setInputFiles('#dump', run.dump)
  await waitForStart(tab)
  await hook(tab).uncapped()
  const menu = async () => (await livePage(tab).progress())?.phase === 'menu'
  await waitFor("the tab's first menu", menu, MENU_MS)
  return tab
}

/** Measures both places in turn; Firefox without a sound device has no normal pace to measure. */
export async function comparePace(battle: RoomBattle, tabs: Tabs, page: string): Promise<void> {
  const { run, game, sound } = battle
  await setPaused(game, true)
  const tab = await gameInTab(battle, tabs, page)
  await setPaused(tab, true)
  const places = { tab: { p: tab, window: tab }, frame: { p: game, window: run.red } }
  const runs = sound.state === 'running'
  if (!runs)
    run.report.note(`no normal pace: the sound is ${sound.state}, and the core waits for it`)
  const figures: Figure[] = []
  for (const place of Array.from({ length: PASSES }, () => PLACES).flat()) {
    const { p, window } = places[place]
    await window.bringToFront()
    await setPaused(p, false)
    for (const pace of runs ? PACES : (['uncapped'] as const)) {
      await hook(p).uncapped(pace === 'uncapped')
      await pause(SETTLE_MS)
      const fps = await measured(p)
      figures.push({ place, pace, fps })
      const at = `canvas ${await canvasOf(p)}, load ${loadAverage()}`
      run.report.note(`pace, ${place}, ${pace}: ${fps.toFixed(1)} frames a second; ${at}`)
    }
    await hook(p).uncapped()
    await setPaused(p, true)
  }
  for (const line of paceLines(figures)) run.report.note(`pace, ${line}`)
  await tab.close()
}
