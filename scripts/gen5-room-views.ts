// The views of Black 2 in the run in Showdown's battle room (#257): the top screen alone over
// Showdown's scene, or both screens, beside each other or one above the other. The run changes the
// view by the bar's own buttons, checks the frame's place and the picture's shape, walks through
// four window sizes for its pictures, and looks at full screen once.
import { covered, frameFault, seen, type Screens } from '../e2e/live-room-seen.ts'
import type { Size } from '../src/web/addon/room-place.ts'
import { pause } from './gen5-live-waits.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import { DESKTOP } from './live-room-browser.ts'
import { waitFor } from './live-room-game.ts'

export type View = 'top' | 'side' | 'stacked'

/** Full HD's window, a scaled laptop's, a small one and half of a screen. */
export const SIZES: readonly Size[] = [
  DESKTOP,
  { width: 1536, height: 729 },
  { width: 1280, height: 585 },
  { width: 768, height: 729 },
]

/** The width over the height of the picture, and the frame's kind, in each view. */
const SHAPES: Readonly<
  Record<View, { readonly ratio: number; readonly screens: Screens; readonly reaches: boolean }>
> = {
  top: { ratio: 4 / 3, screens: 'top', reaches: true },
  side: { ratio: 8 / 3, screens: 'side', reaches: false },
  stacked: { ratio: 2 / 3, screens: 2, reaches: true },
}

/** What the second button offers where both screens stand so. */
const OFFERED: Readonly<Record<'side' | 'stacked', string>> = {
  side: 'Stacked',
  stacked: 'Side by side',
}

const PLACE_MS = 20_000
/** For the add-on to see a new window, whose buttons may move into the picture. */
const LAYOUT_MS = 2_000

const windowOf = ({ run, room }: RoomBattle) => ({ s: run.red, room })

/** What is wrong with the picture's shape for `ratio`, or none. */
async function shapeFault({ game }: RoomBattle, ratio: number): Promise<string | undefined> {
  const box = await game.locator('#game canvas').first().boundingBox()
  if (box === null) return 'no picture'
  const got = box.width / box.height
  return Math.abs(got - ratio) < 0.06
    ? undefined
    : `the picture is ${String(Math.round(box.width))} x ${String(Math.round(box.height))}`
}

/** The fault that stays of `look`, or none once it gives none. */
async function settled(look: () => Promise<string | undefined>): Promise<string | undefined> {
  let fault: string | undefined
  const none = async () => {
    fault = await look()
    return fault === undefined
  }
  await waitFor('the view', none, PLACE_MS).catch(() => undefined)
  return fault
}

/** Waits until the frame stands where `view` has it, with the picture in its shape; the fault that
 * stays, else none. */
export async function viewFault(battle: RoomBattle, view: View): Promise<string | undefined> {
  const { ratio, screens, reaches } = SHAPES[view]
  return settled(async () => {
    const place = frameFault(await seen(windowOf(battle)), reaches, screens)
    return place === undefined ? shapeFault(battle, ratio) : `the frame is ${place}`
  })
}

/** Takes `view` by the bar's buttons; false where Showdown's buttons lie in the scene, which
 * leaves both screens and no choice. */
export async function setView({ game }: RoomBattle, view: View): Promise<boolean> {
  const button = game.locator('#room-view')
  await button.waitFor({ timeout: PLACE_MS })
  if (await button.isDisabled()) return false
  const offers = async () => (await button.textContent()) ?? ''
  if (view === 'top') {
    if ((await offers()) === 'Top screen') await button.click()
    return true
  }
  if ((await offers()) === 'Both screens') await button.click()
  const stand = game.locator('#room-stand')
  await stand.waitFor({ timeout: PLACE_MS })
  if ((await stand.textContent()) !== OFFERED[view]) await stand.click()
  return true
}

/** Notes as a miss a bar that cuts its lines, such as the one that says where to pick. */
async function linesWhole({ game, run }: RoomBattle, where: string): Promise<void> {
  const cut = await game.locator('#room-lines').evaluate((lines) => {
    const { scrollHeight, clientHeight } = lines as unknown as {
      scrollHeight: number
      clientHeight: number
    }
    return scrollHeight - clientHeight
  })
  if (cut > 1) run.report.misses.push(`${where}: the bar cuts ${String(cut)} px of its lines`)
}

/** In the top screen's view no button of Showdown lies under the frame. */
async function topPlace(battle: RoomBattle, where: string): Promise<void> {
  const fault = await viewFault(battle, 'top')
  const under = await settled(async () => {
    const texts = await covered(windowOf(battle))
    return texts.length === 0 ? undefined : `under the frame: ${texts.join(', ')}`
  })
  const faults = [fault, under].filter((each) => each !== undefined)
  battle.run.report.check(
    'topPlace',
    faults.length === 0,
    `${where}: ${faults.join('; ') || 'free'}`,
  )
}

/** One window's pictures in each view. */
async function atSize(battle: RoomBattle, when: string, size: Size): Promise<void> {
  const { run } = battle
  const named = `${when}-${String(size.width)}x${String(size.height)}`
  await run.setSize(run.red, size)
  await pause(LAYOUT_MS)
  for (const view of ['top', 'side', 'stacked'] as const) {
    if (!(await setView(battle, view))) {
      run.report.note(`${named}: Showdown's buttons lie in the picture, so both screens show`)
      await run.shots.red(`${named}-in-scene`)
      return
    }
    if (view === 'top') {
      await topPlace(battle, named)
      await linesWhole(battle, named)
    } else {
      const fault = await viewFault(battle, view)
      if (fault !== undefined) run.report.misses.push(`${named}, ${view}: ${fault}`)
    }
    await run.shots.red(`${named}-${view}`)
  }
}

/** The pictures at each window size in the three views; ends in the top screen at the run's own
 * size. */
export async function tour(battle: RoomBattle, when: string): Promise<void> {
  const { run } = battle
  for (const size of SIZES) await atSize(battle, when, size)
  await run.setSize(run.red, DESKTOP)
  await pause(LAYOUT_MS)
  await setView(battle, 'top')
  await topPlace(battle, `${when}, back at the run's size`)
}

/** Runs in Showdown's page: whether its full screen is our frame, and the window's size. */
function fullIn(): { frame: boolean; width: number; height: number } {
  const scope = globalThis as unknown as {
    document: { fullscreenElement: unknown; querySelector(selector: string): unknown }
    innerWidth: number
    innerHeight: number
  }
  const { fullscreenElement } = scope.document
  return {
    frame:
      fullscreenElement !== null &&
      fullscreenElement === scope.document.querySelector('#irv-room iframe'),
    width: scope.innerWidth,
    height: scope.innerHeight,
  }
}

/** What is wrong with full screen, or none: the frame fills the window with both screens beside
 * each other. */
async function fullFault(battle: RoomBattle): Promise<string | undefined> {
  const now = await battle.run.red.evaluate(fullIn)
  if (!now.frame) return 'the frame is not in full screen'
  const size = await battle.game.evaluate(() => {
    const { innerWidth, innerHeight } = globalThis as unknown as {
      innerWidth: number
      innerHeight: number
    }
    return { width: innerWidth, height: innerHeight }
  })
  const off = Math.max(Math.abs(size.width - now.width), Math.abs(size.height - now.height))
  if (off > 2) return `the page is ${String(size.width)} x ${String(size.height)}`
  return shapeFault(battle, SHAPES.side.ratio)
}

/** Full screen from the top screen, its picture, and the top screen again after it. */
export async function fullScreen(battle: RoomBattle): Promise<void> {
  const { run, game } = battle
  const button = game.locator('#room-full')
  await button.click()
  const full = await settled(() => fullFault(battle))
  await run.shots.red('full-screen')
  await button.click()
  const back = await viewFault(battle, 'top')
  const faults = [full, back && `after it, ${back}`].filter(Boolean)
  run.report.check('fullScreen', faults.length === 0, faults.join('; ') || 'both, then the top')
}
