// The place of Emerald's picture in Showdown's battle room (#248): crisp and centred. From two
// times the game's 240x160 on, it is a whole multiple of it, counted in the screen's own pixels, so
// each pixel of the game is as large as the next. A place that takes no two times gets the largest
// picture that fits, since once the size would leave most of it empty.
//
// The bar stands above the picture. A frame that leaves Showdown's buttons free can be a few pixels
// short of two times below that bar (../addon/room-stand.ts, #260). Then the bar goes beside the
// picture, on its right, where the whole height gives a whole multiple and the strip that is left
// holds the bar. Pure: the caller measures. The frame that the add-on made larger has a fit of its
// own, which both games share (`fitGrown`, ../addon/room-fit.ts, #268).
import { fittings, type Placed, placed, wholeTimes } from '../addon/room-fit'
import type { Size } from '../addon/room-place'
import { FRAME_HEIGHT, FRAME_WIDTH } from '../wasm/frame'

const SCREEN = { count: 1, width: FRAME_WIDTH, height: FRAME_HEIGHT } as const

/** The places of the picture and of the bar, `bar` px high where it stands above, in a page of
 * `area`, in CSS pixels, on a screen of `ratio` pixels to each of them. */
export function fitPicture(area: Size, ratio: number, bar: number): Placed {
  // The bar above comes first.
  const all = fittings(area, SCREEN, { bar })
  const crisp = all.find(({ scale }) => wholeTimes(scale, ratio) >= 2)
  if (crisp === undefined) return placed(all[0], all[0].scale, ratio)
  return placed(crisp, wholeTimes(crisp.scale, ratio) / ratio, ratio)
}
