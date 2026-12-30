// How the screens fit into a frame of Showdown's battle room, for the add-on, which gives the frame
// its size (room-large.ts), and for the pages of both games, which draw into it (#268). The bar
// stands above the screens or, beside one screen, on its right. Pure: the caller measures.
//
// Emerald's page takes whole multiples by a rule of its own (../live/emerald-picture.ts), and the
// top screen in today's frame the largest picture (`fitTop`, room-place.ts). `fitGrown` is for the
// larger frame, which hugs the picture that the add-on chose: where no whole multiple fills it, it
// takes the largest fitting, as the add-on does. So a page whose border is thinner than it says,
// which is a pixel larger than the add-on reckoned, keeps the bar's place.
import {
  BAR_STRIP,
  type Box,
  fitScreens,
  type Layout,
  type Screens,
  type Size,
} from './room-place.ts'

/** A width such as 1.1 times 480 comes a little under its whole number. */
const ROUNDING = 1e-6

/** How many whole pixels of the screen each pixel of the game takes at `scale`, which counts CSS
 * pixels, on a screen of `ratio` pixels to each of them. */
export const wholeTimes = (scale: number, ratio: number): number =>
  Math.floor(scale * ratio + ROUNDING)

/** The place of a picture of `size` centred in `stage`, on whole pixels of the screen. */
function centred(stage: Size, { width, height }: Size, ratio: number): Box {
  const start = (room: number) => Math.max(0, Math.floor((room * ratio) / 2 + ROUNDING) / ratio)
  return { left: start(stage.width - width), top: start(stage.height - height), width, height }
}

/** What goes with the screens: the bar's height above them, the screen's pixels to each CSS pixel,
 * and the layout of two screens where one is asked for. */
interface Around {
  readonly bar: number
  readonly ratio: number
  readonly asked?: Layout | undefined
}

/** The largest picture for one place of the bar. */
export interface Fitting {
  readonly bar: 'above' | 'beside'
  /** The part of the area that the bar leaves. */
  readonly stage: Size
  /** The screens' size at a scale of 1. */
  readonly unit: Size
  readonly scale: number
}

/** The first of `all` with the largest scale. */
export const largest = <Of extends Pick<Fitting, 'scale'>>(all: readonly [Of, ...Of[]]): Of =>
  all.reduce((most, next) => (next.scale > most.scale ? next : most))

/** `unit` at `scale`. */
const scaled = ({ width, height }: Size, scale: number): Size => ({
  width: width * scale,
  height: height * scale,
})

/** The largest picture of `screens` in the frame's whole `area` with the bar above it, and for one
 * screen beside it too. Two screens keep the bar above them, as in today's frame. */
export function fittings(
  area: Size,
  screens: Screens,
  { bar, asked }: Omit<Around, 'ratio'>,
): readonly [Fitting, ...Fitting[]] {
  const fitted = (place: Fitting['bar'], stage: Size): Fitting => {
    const { layout, picture } = fitScreens(stage, screens, asked)
    const columns = layout === 'side' ? screens.count : 1
    const rows = layout === 'side' ? 1 : screens.count
    const unit = { width: columns * screens.width, height: rows * screens.height }
    return { bar: place, stage, unit, scale: picture.width / unit.width }
  }
  const above = fitted('above', { width: area.width, height: area.height - bar })
  if (screens.count === 2) return [above]
  return [above, fitted('beside', { width: area.width - BAR_STRIP, height: area.height })]
}

/** The places of the bar and of a picture, which counts from the stage's corner. */
export interface Placed {
  readonly bar: 'above' | 'beside'
  readonly picture: Box
}

/** `fitting` at `scale`: centred in its stage, which beside the bar is as wide as the picture. */
export function placed({ bar, stage, unit }: Fitting, scale: number, ratio: number): Placed {
  const picture = scaled(unit, scale)
  const own = bar === 'beside' ? { ...stage, width: picture.width } : stage
  return { bar, picture: centred(own, picture, ratio) }
}

/** How far a frame may reach past the picture it was made for: the frame and the page count whole
 * CSS pixels, and its border can be thinner than it says. */
const SLACK = 3

/** Whether `picture` fills `stage` in one direction. A page's size can lose a part of a pixel, so
 * the picture may pass it by less than one. */
function fills(stage: Size, picture: Size): boolean {
  const rest = [stage.width - picture.width, stage.height - picture.height]
  return Math.min(...rest) > -1 && Math.min(...rest) < SLACK
}

/** The place of `screens` and of the bar in the larger frame's `area`: the whole multiple that the
 * add-on made the frame for, else the largest picture. */
export function fitGrown(area: Size, screens: Screens, around: Around): Placed {
  const { ratio } = around
  for (const fitting of fittings(area, screens, around)) {
    const { stage, unit } = fitting
    // One pixel more in each direction, for the part that the page's size lost.
    const most = Math.min((stage.width + 1) / unit.width, (stage.height + 1) / unit.height)
    const scale = wholeTimes(most, ratio) / ratio
    if (fills(stage, scaled(unit, scale))) return placed(fitting, scale, ratio)
  }
  const most = largest(fittings(area, screens, around))
  return placed(most, most.scale, ratio)
}
