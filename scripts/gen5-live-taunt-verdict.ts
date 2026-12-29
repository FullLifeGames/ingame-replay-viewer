// The verdict of the two refusals of the live run of Taunt's words (#272, `--taunt`): the game's
// line stands in the box at the foot of the upper screen, in white letters. The run cannot read
// them, so it holds two frames against each other: each holds words, and the words differ. A menu
// that words both refusals by the lock shows the same line twice. Pure: gen5-live-taunt-steps.ts
// runs under plain Node.
import { letters, otherWords } from './gen5-live-letters.ts'
import { pixelsOf } from './png-colours.ts'

/** The box at the foot of the upper screen, on the core's frames. */
const BOX = { x: [4, 250], y: [154, 188] } as const
/** How many pixels of letters a line of words has at the least. */
const TEXT = 100

/** Why the frames of the two refusals do not show two lines of words, or undefined where they do. */
export function wordsFault(first: Buffer | undefined, second: Buffer | undefined) {
  if (first === undefined || second === undefined) return 'no frame of a refusal'
  const isWhite = (rgb: readonly number[]) => Math.min(...rgb) > 190
  const [one, two] = [first, second].map((png) => letters(pixelsOf(png), BOX, isWhite))
  if (!one || !two || one.size < TEXT || two.size < TEXT) return 'no words in the box of a refusal'
  return otherWords(one, two) ? undefined : 'the two refusals show the same words'
}
