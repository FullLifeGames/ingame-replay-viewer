// The larger battle in the run in Showdown's battle room (#268, `--large`): at the first menu, in a
// window of 1600 x 900, the top screen stands at three of the screen's pixels to each of the
// game's, and each block of that many holds one colour, read from the canvas and from a screenshot
// of the page. `--ratio 1.25` does the same in a window of 1536 x 729 at that pixel ratio. At a
// ratio of 1 the run then takes the speed line at the larger and at the smaller size, in turn,
// three times each.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { covered, seen } from '../e2e/live-room-seen.ts'
import type { Size } from '../src/web/addon/room-place.ts'
import { pause } from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { checkLoads, type RoomBattle } from './gen5-room-battle.ts'
import { endBattle } from './gen5-room-end.ts'
import { rateLine, type Sample, sampleOf, speedVerdict } from './gen5-room-large-verdict.ts'
import { viewFault } from './gen5-room-views.ts'
import { blockVerdict } from './live-room-blocks.ts'
import { DESKTOP } from './live-room-browser.ts'
import { waitFor } from './live-room-game.ts'
import { boxOf, canvasPixels, shotPixels, sizeSaid } from './live-room-pictures.ts'

/** Showdown's window at each pixel ratio of the run. */
const WINDOWS: Readonly<Partial<Record<number, Size>>> = {
  1: DESKTOP,
  1.25: { width: 1536, height: 729 },
}
/** The top screen's own pixels, and the screen's pixels to each of them in both windows. */
const NATIVE = { width: 256, height: 192 }
const BLOCK = 3
const PAIRS = 3
/** Past the last minute that the speed line counts, so none of the size before is in it. */
const MEASURE_MS = 65_000
const SIZE_MS = 30_000

const windowOf = ({ run, room }: RoomBattle) => ({ s: run.red, room })
const picture = ({ game }: RoomBattle) => game.locator('#game canvas').first()

/** Waits until the frame stands at the size that `grown` asks for, with the button to match. */
async function atSize(battle: RoomBattle, grown: boolean): Promise<void> {
  const button = battle.game.locator('#room-size')
  const offers = grown ? 'Smaller' : 'Larger'
  await waitFor(
    `the ${grown ? 'larger' : 'smaller'} frame`,
    async () => {
      const rule = (await seen(windowOf(battle))).larger !== undefined
      return rule === grown && (await button.isVisible()) && (await button.textContent()) === offers
    },
    SIZE_MS,
  )
}

/** The frame and the picture in the larger size. */
async function checkGrown(battle: RoomBattle): Promise<void> {
  const { run } = battle
  const fault = await viewFault(battle, 'top')
  const under = await covered(windowOf(battle))
  const box = await boxOf(picture(battle))
  const ratio = run.options.ratio
  const [wide, high] = [box.width * ratio, box.height * ratio]
  const whole =
    Math.abs(wide - NATIVE.width * BLOCK) <= 1 && Math.abs(high - NATIVE.height * BLOCK) <= 1
  const ok = fault === undefined && under.length === 0 && whole
  const saw =
    `the picture ${sizeSaid(box)} at a ratio of ${String(ratio)}; ` +
    (fault ?? 'the frame in place') +
    (under.length === 0 ? '' : `; under it: ${under.join(', ')}`)
  run.report.check('largeGrown', ok, saw)
}

/** The blocks on the canvas and on the screen; both pictures stay in the run's folder. */
async function checkSharp(battle: RoomBattle): Promise<void> {
  const { run } = battle
  const { ratio, frames } = run.options
  const { pixels, png } = await canvasPixels(picture(battle))
  writeFileSync(join(frames, `large-canvas-${String(ratio)}.png`), png)
  const region = { left: 0, top: 0, width: pixels.width, height: pixels.height }
  const canvas = blockVerdict(pixels, { region, native: NATIVE, block: BLOCK })
  run.report.check('largeCanvas', canvas.ok, canvas.saw)
  await run.shots.red(`large-${String(ratio)}`)
  const shot = await shotPixels(run.red, await boxOf(picture(battle)), ratio)
  const screen = blockVerdict(shot.pixels, { region: shot.region, native: NATIVE, block: BLOCK })
  run.report.check('largeScreen', screen.ok, screen.saw)
}

/** The speed line after a minute at one size. */
async function sample(battle: RoomBattle, grown: boolean): Promise<Sample | undefined> {
  const { run, game } = battle
  await atSize(battle, grown)
  await pause(MEASURE_MS)
  const line = await hook(game).figures()
  run.report.note(`speed, ${grown ? 'larger' : 'smaller'}: ${line}`)
  return sampleOf(line)
}

/** Larger and smaller in turn at one menu, at the game's normal pace. */
async function speed(battle: RoomBattle): Promise<void> {
  const { run, game } = battle
  const button = game.locator('#room-size')
  const large: Sample[] = []
  const small: Sample[] = []
  await hook(game).uncapped(false)
  for (let pair = 0; pair < PAIRS; pair += 1) {
    for (const [grown, into] of [
      [true, large],
      [false, small],
    ] as const) {
      const got = await sample(battle, grown)
      if (got) into.push(got)
      await button.click()
    }
  }
  await atSize(battle, true)
  await hook(game).uncapped()
  const { ok, saw } = speedVerdict(large, small)
  const whole = large.length === PAIRS && small.length === PAIRS
  run.report.check('largeSpeed', ok && whole, saw)
  run.report.note(rateLine(large, small))
}

/** The run's part at the first menu of the battle `first`, and its end. */
export async function playLarge(first: RoomBattle): Promise<void> {
  const { run } = first
  const size = WINDOWS[run.options.ratio] ?? DESKTOP
  await run.setSize(run.red, size)
  await atSize(first, true)
  // No pointer over the game: EmulatorJS would show its bar there.
  await run.red.mouse.move(size.width - 2, size.height - 2)
  await checkGrown(first)
  await checkSharp(first)
  if (run.options.ratio === 1) await speed(first)
  await run.setSize(run.red, DESKTOP)
  checkLoads(first, 'at the first menu')
  await endBattle(first)
}
