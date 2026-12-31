// The letters of a line on a frame (#272): the places of the pixels in a box that the caller takes
// for text. Two boxes hold other words where these places differ. The verdicts of the pop-up and of
// the refusals read their lines by it. Pure: the run's steps run under plain Node.
import type { pixelsOf } from './png-colours.ts'

export type Pixels = ReturnType<typeof pixelsOf>

/** Two lines of other words differ in more than this share of their letters' pixels. */
const OTHER = 0.3

/** The columns and rows of a box, each from its first to behind its last. */
export interface Box {
  readonly x: readonly [number, number]
  readonly y: readonly [number, number]
}

/** The places of the pixels in `box` that are `text`, counted from the box's own corner. */
export function letters(
  pixels: Pixels,
  { x, y }: Box,
  text: (rgb: readonly number[]) => boolean,
): ReadonlySet<number> {
  const found = new Set<number>()
  for (let row = y[0]; row < y[1]; row += 1) {
    for (let column = x[0]; column < x[1]; column += 1) {
      if (text(pixels.at(column, row))) found.add((row - y[0]) * (x[1] - x[0]) + column - x[0])
    }
  }
  return found
}

/** How much `one` and `two` differ: the share of the places that only one of them holds. */
function difference(one: ReadonlySet<number>, two: ReadonlySet<number>): number {
  const both = [...one].filter((at) => two.has(at)).length
  const either = one.size + two.size - both
  return either === 0 ? 0 : (either - both) / either
}

export const otherWords = (one: ReadonlySet<number>, two: ReadonlySet<number>): boolean =>
  difference(one, two) > OTHER

/** Whether `one` and `two` are the same letters to the pixel. */
export const sameLetters = (one: ReadonlySet<number>, two: ReadonlySet<number>): boolean =>
  difference(one, two) === 0
