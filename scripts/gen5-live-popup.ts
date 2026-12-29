// The foe's ability pop-up on a frame of a live run (#272, `--targets`): a dark bar on the right of
// the upper screen, the Pokémon's name on its first line and the ability's on its second. A pop-up
// of a Pokémon whose ability the client does not hold shows the first line alone, so the run reads
// whether the second holds white text. The places are those of the core's frames, both screens one
// above the other at their own size. Pure: gen5-live-targets-steps.ts runs under plain Node.
import { pixelsOf } from './png-colours.ts'

type Pixels = ReturnType<typeof pixelsOf>

/** The rows searched for the bar: below the foe's edge of the screen and above the near gauges. */
const ROWS = { from: 30, to: 95 }
/** The columns at the right edge, which the bar covers in every row of it. */
const EDGE = { from: 236, to: 256 }
/** The columns a bar that has slid in covers. */
const BODY = { from: 150, to: 256 }
/** The columns at the left edge, dark only where the whole screen is. */
const LEFT = { from: 0, to: 20 }
/** A bar is at least this many rows high; its second line starts this many rows below its top. */
const HEIGHT = 10
const LINE = { from: 8, to: 16 }
/** How many white pixels a line of text has at the least. */
const TEXT = 20
/** The share of the body's pixels that are the bar's grey, its text or the text's shadow. */
const COVERED = 0.95
const BAR = 24

/** The bar's own flat grey; the scenery behind it has dark bands of other colours. */
const isBar = (rgb: readonly number[]) => rgb.every((one) => Math.abs(one - BAR) <= 4)
const isWhite = (rgb: readonly number[]) => Math.min(...rgb) > 190
/** What a bar that has slid in holds: its grey, its text in white and the text's shadow. */
const isPart = (rgb: readonly number[]) => isBar(rgb) || isWhite(rgb) || Math.max(...rgb) <= 12

interface Span {
  readonly from: number
  readonly to: number
}

/** The share of the pixels in `x` and `y` that pass `test`. */
function share(pixels: Pixels, x: Span, y: Span, test: (rgb: readonly number[]) => boolean) {
  let passed = 0
  for (let row = y.from; row < y.to; row += 1) {
    for (let column = x.from; column < x.to; column += 1) {
      if (test(pixels.at(column, row))) passed += 1
    }
  }
  return passed / ((x.to - x.from) * (y.to - y.from))
}

/** The top row of the first run of HEIGHT rows of the bar's grey at the right edge. */
function barTop(pixels: Pixels): number | undefined {
  let top = ROWS.from
  for (let y = ROWS.from; y < ROWS.to; y += 1) {
    if (share(pixels, EDGE, { from: y, to: y + 1 }, isBar) < 1) top = y + 1
    else if (y - top + 1 >= HEIGHT) return top
  }
  return undefined
}

/** What the frame shows of the foe's pop-up: none, or one that has slid in with or without the
 * ability's line. */
export function farPopup(png: Buffer): 'none' | 'named' | 'nameless' {
  const pixels = pixelsOf(png)
  const top = barTop(pixels)
  if (top === undefined) return 'none'
  const bar = { from: top, to: top + HEIGHT }
  const slid = share(pixels, BODY, bar, isPart)
  if (slid < COVERED || share(pixels, LEFT, bar, isBar) === 1) return 'none'
  const line = { from: top + LINE.from, to: top + LINE.to }
  const area = (BODY.to - BODY.from) * (line.to - line.from)
  return share(pixels, BODY, line, isWhite) * area >= TEXT ? 'named' : 'nameless'
}

/** Why the film of a round that opens the foe's pop-up does not show it with its ability, or
 * undefined where every frame with the pop-up holds one and at least one frame has it. */
export function popupFault(film: readonly Buffer[]): string | undefined {
  const seen = film.map(farPopup).filter((frame) => frame !== 'none')
  if (seen.length === 0) return 'no frame shows the pop-up'
  const nameless = seen.filter((frame) => frame === 'nameless').length
  if (nameless === 0) return undefined
  return `${String(nameless)} of ${String(seen.length)} frames with the pop-up show no ability`
}
