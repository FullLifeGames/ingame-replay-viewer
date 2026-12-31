// What the run of Black 2 in a low window of Showdown's (#270, `--low`, gen5-room-low.ts) judges of
// what it saw. Each verdict fails where the run never saw the thing it judges: no frame noted, no
// look at the game on its way, no button, no picture. Pure.

export interface Verdict {
  readonly ok: boolean
  readonly saw: string
}

/** One growth of the window: the browser's frames with our frame in sight and Showdown's buttons
 * under the scene, the buttons ours lay over then, and whether the game played a turn as the window
 * began to grow. */
export interface Grown {
  readonly frames: number
  readonly covered: readonly string[]
  readonly playing: boolean
}

const miss = (saw: string): Verdict => ({ ok: false, saw })

export function grownVerdict(growths: readonly Grown[]): Verdict {
  if (growths.length === 0) return miss('no frame was noted: the window never grew')
  for (const [at, { frames, covered }] of growths.entries()) {
    const growth = `growth ${String(at + 1)}`
    if (frames === 0) return miss(`no frame was noted in ${growth}`)
    if (covered.length > 0) return miss(`covered in ${growth}: ${covered.join(', ')}`)
  }
  if (growths[0]?.playing !== true) return miss('the turn did not play as the window grew')
  const noted = growths.map(({ frames }) => String(frames)).join(' and ')
  return {
    ok: true,
    saw: `${noted} of the browser's frames with Showdown's buttons under the scene`,
  }
}

/** A look before the game stood: whether the page said it was on its way to the turn, and whether
 * our frame had shown at any of the browser's frames since before the press. */
export interface Look {
  readonly going: boolean
  readonly showed: boolean
}

export function flashVerdict(looks: readonly Look[]): Verdict {
  const way = looks.filter(({ going }) => going).length
  if (way === 0) return miss('no look found the game on its way')
  if (looks.some(({ showed }) => showed)) return miss('the frame showed before the game stood')
  return { ok: true, saw: `never in sight, ${String(way)} looks at the game on its way` }
}

const CATCHING = 'Back to Black 2\nBlack 2 is catching up.'

/** The add-on's button on the way, by its words at each look; none where no button showed. */
export function wordsVerdict(read: readonly (string | undefined)[]): Verdict {
  const words = read.filter((each) => each !== undefined)
  if (words.includes(CATCHING)) return { ok: true, saw: 'the button says it in its second line' }
  const last = words.at(-1)
  return miss(last === undefined ? 'no button found' : `the button read "${last}"`)
}

/** The bar's button of the list: how many the page holds, whether it shows, and the list's open
 * rows. */
export interface ListButton {
  found: number
  visible: boolean
  rows: number
}

/** The button belongs in the bar where the list has an open row, and there alone. */
export function listVerdict({ found, visible, rows }: ListButton): Verdict {
  if (found === 0) return miss('the bar holds no button of the list')
  const saw = `${visible ? 'shows' : 'away'}, with ${rows === 0 ? 'no row' : String(rows)} in the list`
  return { ok: visible === rows > 0, saw }
}

/** The width over the height of both screens, one above the other and beside each other. */
const BOTH = [2 / 3, 8 / 3] as const

/** What the run saw of both screens: the picture's box, whether the frame showed, and whether the
 * bar offered a choice of views. */
export interface Screens {
  readonly picture?: { readonly width: number; readonly height: number } | undefined
  readonly frame: boolean
  readonly choice: boolean
}

export function screensVerdict({ picture, frame, choice }: Screens): Verdict {
  if (picture === undefined) return miss('no picture found')
  if (!frame) return miss('the frame is out of sight')
  const size = `${String(Math.round(picture.width))} x ${String(Math.round(picture.height))}`
  const ratio = picture.width / picture.height
  if (!BOTH.some((each) => Math.abs(each - ratio) < 0.06)) return miss(`the picture is ${size}`)
  if (choice) return miss('the bar offers a choice of views')
  return { ok: true, saw: `a picture of ${size}, no choice of views` }
}
