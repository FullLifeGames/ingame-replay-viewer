// The place of Emerald's picture in Showdown's battle room (#248): crisp and centred. From two
// times the game's 240x160 on, it is a whole multiple of it, counted in the screen's own pixels, so
// each pixel of the game is as large as the next. A place that takes no two times gets the largest
// picture that fits, since once the size would leave most of it empty.
//
// The bar stands above the picture. A frame that leaves Showdown's buttons free can be a few pixels
// short of two times below that bar (../addon/room-stand.ts, #260). Then the bar goes beside the
// picture, on its right, where the whole height gives a whole multiple and the strip that is left
// holds the bar. Pure: the caller measures.
import { BAR_STRIP, type Box, fitScreens, type Size } from '../addon/room-place'
import { FRAME_HEIGHT, FRAME_WIDTH } from '../wasm/frame'

const SCREEN = { count: 1, width: FRAME_WIDTH, height: FRAME_HEIGHT } as const
/** A width such as 1.1 times 480 comes a little under its whole number. */
const ROUNDING = 1e-6

export interface Picture {
  readonly bar: 'beside' | 'above'
  /** The picture's place in the stage, the part of the page that the bar leaves. */
  readonly picture: Box
}

/** The places of the picture and of the bar, `bar` px high where it stands above, in a page of
 * `area`, in CSS pixels, on a screen of `ratio` pixels to each of them. */
export function fitPicture(area: Size, ratio: number, bar: number): Picture {
  const times = (size: Size) => (fitScreens(size, SCREEN).picture.width * ratio) / FRAME_WIDTH
  const whole = (size: Size) => Math.floor(times(size) + ROUNDING)
  /** The picture at `scale` CSS pixels to each of the game's, centred in `stage`. */
  const centred = (stage: Size, scale: number): Box => {
    const [width, height] = [FRAME_WIDTH * scale, FRAME_HEIGHT * scale]
    const start = (room: number) => Math.max(0, Math.floor((room * ratio) / 2 + ROUNDING) / ratio)
    return { left: start(stage.width - width), top: start(stage.height - height), width, height }
  }
  const below = { width: area.width, height: area.height - bar }
  const beside = whole({ width: area.width - BAR_STRIP, height: area.height })
  if (whole(below) < 2 && beside >= 2) {
    const width = (FRAME_WIDTH * beside) / ratio
    return { bar: 'beside', picture: centred({ width, height: area.height }, beside / ratio) }
  }
  const scale = (whole(below) >= 2 ? whole(below) : times(below)) / ratio
  return { bar: 'above', picture: centred(below, scale) }
}
