// The larger picture of Emerald in Showdown's battle room (#268), at the first menu of a run with a
// reload, in its window of 1600 x 900: the picture stands at three of the screen's pixels to each of
// the game's, and each block of that many holds one colour on a screenshot of the page. The game's
// own canvas holds its 240 x 160 pixels, which the browser scales, so there is nothing to read
// there. "Smaller" brings today's picture, and "Larger" the larger one again.
import { covered, frameFault, seen } from '../e2e/live-room-seen.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { FRAME_HEIGHT, FRAME_WIDTH } from '../src/web/wasm/frame.ts'
import { pause } from './gen5-live-waits.ts'
import type { Battle } from './live-emerald-room-battle.ts'
import { blockVerdict } from './live-room-blocks.ts'
import { waitFor } from './live-room-game.ts'
import { boxOf, shotPixels, sizeSaid } from './live-room-pictures.ts'

const NATIVE = { width: FRAME_WIDTH, height: FRAME_HEIGHT }
const BLOCK = 3
/** For the sentence on the sound to go after a press. */
const SETTLE_MS = 2_000
const SIZE_MS = 30_000

/** Waits until the frame stands at the size that `grown` asks for, with the button to match, and
 * gives the picture's box and what is wrong with the frame's place. */
async function atSize(
  { run, room, game }: Battle,
  grown: boolean,
): Promise<{ box: Box; faults: string[] }> {
  const window = { s: run.red, room }
  const button = game.locator('#room-size')
  const offers = grown ? 'Smaller' : 'Larger'
  await waitFor(
    `the ${grown ? 'larger' : 'smaller'} frame`,
    async () => {
      const rule = (await seen(window)).larger !== undefined
      return rule === grown && (await button.isVisible()) && (await button.textContent()) === offers
    },
    SIZE_MS,
  )
  await pause(SETTLE_MS)
  const place = frameFault(await seen(window), true, 1)
  const under = await covered(window)
  const faults = [
    ...(place === undefined ? [] : [`the frame is ${place}`]),
    ...(under.length === 0 ? [] : [`under it: ${under.join(', ')}`]),
  ]
  return { box: await boxOf(game.locator('#screen')), faults }
}

const isLarger = ({ width, height }: Box) =>
  Math.abs(width - NATIVE.width * BLOCK) <= 1 && Math.abs(height - NATIVE.height * BLOCK) <= 1

/** A whole number of the screen's pixels to each of the game's, under the larger picture's. */
const isTodays = ({ width, height }: Box) =>
  width < NATIVE.width * BLOCK &&
  width % NATIVE.width === 0 &&
  height === (width / NATIVE.width) * NATIVE.height

async function larger(battle: Battle): Promise<void> {
  const { run } = battle
  const { box, faults } = await atSize(battle, true)
  await run.red.screenshot({ path: `${run.options.frames}/large.png` })
  const shot = await shotPixels(run.red, box, 1)
  const blocks = blockVerdict(shot.pixels, { region: shot.region, native: NATIVE, block: BLOCK })
  const ok = isLarger(box) && blocks.ok && faults.length === 0
  run.report.check('larger', ok, [`the picture ${sizeSaid(box)}`, blocks.saw, ...faults].join('; '))
}

async function smaller(battle: Battle): Promise<void> {
  const button = battle.game.locator('#room-size')
  await button.click()
  const small = await atSize(battle, false)
  await button.click()
  const again = await atSize(battle, true)
  const faults = [...small.faults, ...again.faults]
  const ok = isTodays(small.box) && isLarger(again.box) && faults.length === 0
  const saw = `the picture ${sizeSaid(small.box)}, then ${sizeSaid(again.box)}`
  battle.run.report.check('smaller', ok, [saw, ...faults].join('; '))
}

/** Looks at both sizes and leaves the frame larger, as it opened. A step that fails is a miss of its
 * check, and the run goes on. */
export async function checkLarger(battle: Battle): Promise<void> {
  // A press on the game ends the sentence on its sound, which lies over the picture.
  await battle.game.locator('#stage').click()
  for (const [name, look] of [
    ['larger', larger],
    ['smaller', smaller],
  ] as const) {
    await look(battle).catch((error: unknown) => {
      battle.run.report.check(name, false, String(error))
    })
  }
}
