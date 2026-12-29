// Whether a game's picture is sharp on the screen (#268): drawn at a whole number of pixels for each
// of the game's, every block of that many holds one colour. A blank picture does so too, so one of
// few colours fails. Pure.
import type { Box, Size } from '../src/web/addon/room-place.ts'

export interface Pixels extends Size {
  at(x: number, y: number): readonly [number, number, number]
}

/** Where the picture stands in the pixels, the game's own size, and the pixels of each of them. */
export interface Want {
  readonly region: Box
  readonly native: Size
  readonly block: number
}

export interface Verdict {
  readonly ok: boolean
  readonly saw: string
}

const MIN_COLOURS = 8
/** A box of the page comes a little beside its whole number. */
const ROUNDING = 0.001

const miss = (saw: string): Verdict => ({ ok: false, saw })
const sizeText = ({ width, height }: Size) => `${String(width)} x ${String(height)}`

interface Span {
  readonly from: number
  readonly to: number
}

interface Count {
  readonly blocks: number
  readonly mixed: number
  readonly colours: number
}

const isMixed = (pixels: Pixels, x: number, y: number, block: number): boolean => {
  const first = pixels.at(x, y).join()
  return Array.from({ length: block * block }, (_, at) =>
    pixels.at(x + (at % block), y + Math.floor(at / block)).join(),
  ).some((colour) => colour !== first)
}

/** The whole blocks from the spans' starts. */
function counted(pixels: Pixels, across: Span, down: Span, block: number): Count {
  let blocks = 0
  let mixed = 0
  const colours = new Set<string>()
  for (let y = down.from; y + block <= down.to; y += block) {
    for (let x = across.from; x + block <= across.to; x += block) {
      blocks += 1
      colours.add(pixels.at(x, y).join())
      if (isMixed(pixels, x, y, block)) mixed += 1
    }
  }
  return { blocks, mixed, colours: colours.size }
}

/** The count with the fewest mixed blocks: the picture may start between two blocks of the region,
 * where a page of a fractional pixel ratio puts the frame. */
function best(pixels: Pixels, { region, block }: Want): Count {
  const span = (start: number, length: number, shift: number): Span => ({
    from: Math.ceil(start - ROUNDING) + shift,
    to: Math.floor(start + length + ROUNDING),
  })
  const shifts = Array.from({ length: block * block }, (_, at) =>
    counted(
      pixels,
      span(region.left, region.width, at % block),
      span(region.top, region.height, Math.floor(at / block)),
      block,
    ),
  )
  return shifts.reduce((most, next) => (next.mixed < most.mixed ? next : most))
}

export function blockVerdict(pixels: Pixels, want: Want): Verdict {
  const { region, native, block } = want
  const drawn = { width: native.width * block, height: native.height * block }
  const off = Math.max(Math.abs(region.width - drawn.width), Math.abs(region.height - drawn.height))
  if (off > 1) {
    const got = { width: Math.round(region.width), height: Math.round(region.height) }
    return miss(`the picture is ${sizeText(got)}, not ${sizeText(drawn)}`)
  }
  const past =
    region.left + region.width > pixels.width + 1 || region.top + region.height > pixels.height + 1
  if (past) return miss(`the picture reaches past the ${sizeText(pixels)} read`)
  const { blocks, mixed, colours } = best(pixels, want)
  // A shift loses the last column and row.
  if (blocks < (native.width - 1) * (native.height - 1)) return miss(`${String(blocks)} blocks`)
  if (colours < MIN_COLOURS) return miss(`the picture holds ${String(colours)} colour`)
  const saw = `${String(mixed)} of ${String(blocks)} blocks of ${String(block)} x ${String(block)} hold more than one colour`
  return { ok: mixed === 0, saw }
}
