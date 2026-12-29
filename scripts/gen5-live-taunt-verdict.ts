// The verdict of the two refusals of the live run of Taunt's words (#272, `--taunt`): the game's
// line stands in the box at the foot of the upper screen, in white letters. The run cannot read
// them, so it holds two frames against each other: each holds words, and the words differ. A menu
// that words both refusals by the lock shows the same line twice. Pure: gen5-live-taunt-steps.ts
// runs under plain Node.
import { pixelsOf } from './png-colours.ts'

/** The box at the foot of the upper screen, on the core's frames. */
const BOX: Readonly<Record<'x' | 'y', readonly [number, number]>> = { x: [4, 250], y: [154, 188] }
/** How many white pixels a line of words has at the least. */
const TEXT = 100
/** Two lines of other words differ in more than this share of their white pixels. */
const OTHER = 0.3

/** The places of the white pixels in the box. */
function letters(png: Buffer): Set<number> {
  const pixels = pixelsOf(png)
  const white = new Set<number>()
  for (let y = BOX.y[0]; y < BOX.y[1]; y += 1) {
    for (let x = BOX.x[0]; x < BOX.x[1]; x += 1) {
      if (Math.min(...pixels.at(x, y)) > 190) white.add(y * pixels.width + x)
    }
  }
  return white
}

/** Why the frames of the two refusals do not show two lines of words, or undefined where they do. */
export function wordsFault(first: Buffer | undefined, second: Buffer | undefined) {
  if (first === undefined || second === undefined) return 'no frame of a refusal'
  const [one, two] = [letters(first), letters(second)]
  if (one.size < TEXT || two.size < TEXT) return 'no words in the box of a refusal'
  const both = [...one].filter((at) => two.has(at)).length
  const either = one.size + two.size - both
  return (either - both) / either > OTHER ? undefined : 'the two refusals show the same words'
}
