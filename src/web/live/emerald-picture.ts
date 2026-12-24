// The place of Emerald's picture in Showdown's battle room (#248): crisp and centred. From two
// times the game's 240x160 on, it is a whole multiple of it, counted in the screen's own pixels, so
// each pixel of the game is as large as the next. A place that takes no two times gets the largest
// picture that fits, since once the size would leave most of it empty. Pure: the caller measures.
import { type Box, fitScreens, type Size } from '../addon/room-place'
import { FRAME_HEIGHT, FRAME_WIDTH } from '../wasm/frame'

const SCREEN = { count: 1, width: FRAME_WIDTH, height: FRAME_HEIGHT } as const
/** A width such as 1.1 times 480 comes a little under its whole number. */
const ROUNDING = 1e-6

/** The picture's place in `area`, in CSS pixels, on a screen of `ratio` pixels to each of them. */
export function fitPicture(area: Size, ratio: number): Box {
  const times = (fitScreens(area, SCREEN).picture.width * ratio) / FRAME_WIDTH
  const whole = Math.floor(times + ROUNDING)
  const scale = (whole >= 2 ? whole : times) / ratio
  const [width, height] = [FRAME_WIDTH * scale, FRAME_HEIGHT * scale]
  const start = (room: number) => Math.max(0, Math.floor((room * ratio) / 2 + ROUNDING) / ratio)
  return { left: start(area.width - width), top: start(area.height - height), width, height }
}
