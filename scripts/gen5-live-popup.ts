// The foe's ability pop-up on a frame of a live run (#272, `--targets`): a dark bar on the right of
// the upper screen, the Pokémon's name on its first line and the ability's on its second. A pop-up
// of a Pokémon whose ability the client does not hold shows the first line alone, so the run reads
// the second. The places are those of the core's frames, both screens one above the other at their
// own size. Pure: gen5-live-targets-steps.ts runs under plain Node.
import { letters, otherWords, type Pixels, sameLetters } from './gen5-live-letters.ts'
import { pixelsOf } from './png-colours.ts'

/** The rows searched for the bar: below the foe's edge of the screen and above the near gauges. */
const ROWS = { from: 30, to: 95 }
/** The columns at the right edge, which the bar covers in every row of it. */
const EDGE = { from: 236, to: 256 }
/** The columns a bar that has slid in covers. */
const BODY = { from: 150, to: 256 }
/** The columns at the left edge, dark only where the whole screen is. */
const LEFT = { from: 0, to: 20 }
/** A bar is at least this many rows high. Its two lines, counted from its top row. */
const HEIGHT = 10
const NAME = { from: -4, to: 7 }
const LINE = { from: 8, to: 16 }
/** How many pixels of letters a line of text has at the least. */
const TEXT = 20
/** The share of the body's pixels that are the bar's grey, its text or the text's shadow. */
const COVERED = 0.95
const BAR = 24

/** The bar's own flat grey; the scenery behind it has dark bands of other colours. */
const isBar = (rgb: readonly number[]) => rgb.every((one) => Math.abs(one - BAR) <= 4)
const isWhite = (rgb: readonly number[]) => Math.min(...rgb) > 190
/** The one colour of the pop-up's letters: a sprite that stands over the bar is light in others. */
const isLetter = (rgb: readonly number[]) => rgb.every((one) => Math.abs(one - 227) <= 2)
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

/** The letters of the two lines of a bar that has slid in. */
interface Popup {
  readonly name: ReadonlySet<number>
  readonly line: ReadonlySet<number>
}

/** The pop-up of a frame: a bar that has slid in and holds a name. The bar comes before its text. */
function popupAt(png: Buffer): Popup | undefined {
  const pixels = pixelsOf(png)
  const top = barTop(pixels)
  if (top === undefined) return undefined
  const bar = { from: top, to: top + HEIGHT }
  const slid = share(pixels, BODY, bar, isPart)
  if (slid < COVERED || share(pixels, LEFT, bar, isBar) === 1) return undefined
  const read = ({ from, to }: Span) =>
    letters(pixels, { x: [BODY.from, BODY.to], y: [top + from, top + to] }, isLetter)
  const name = read(NAME)
  return name.size < TEXT ? undefined : { name, line: read(LINE) }
}

/** What the frame shows of the foe's pop-up: none, or one with or without the ability's line. */
export function farPopup(png: Buffer): 'none' | 'named' | 'nameless' {
  const popup = popupAt(png)
  if (popup === undefined) return 'none'
  return popup.line.size < TEXT ? 'nameless' : 'named'
}

const stands = (one: Popup, other: Popup | undefined) =>
  other !== undefined && sameLetters(one.name, other.name) && sameLetters(one.line, other.line)

/** The pop-ups of `film` whose lines stand: the same on the frame before or after. The game writes a
 * second ability's line into the bar that is open, and a frame may catch it half written. */
function standing(shown: readonly (Popup | undefined)[]): Popup[] {
  return shown.flatMap((one, i) =>
    one && (stands(one, shown[i - 1]) || stands(one, shown[i + 1])) ? [one] : [],
  )
}

/** Why the film of a round that opens the foe's two pop-ups does not show both with their abilities,
 * or undefined where no standing frame lacks one and two of them name different abilities. */
export function popupFault(film: readonly Buffer[]): string | undefined {
  const shown = film.map(popupAt)
  if (shown.every((one) => one === undefined)) return 'no frame shows the pop-up'
  const rest = standing(shown)
  const nameless = rest.filter(({ line }) => line.size < TEXT).length
  if (nameless > 0) {
    return `${String(nameless)} of ${String(rest.length)} frames with the pop-up show no ability`
  }
  const [first] = rest
  if (first && rest.some(({ line }) => otherWords(first.line, line))) return undefined
  return 'the film does not show two pop-ups with two abilities'
}
