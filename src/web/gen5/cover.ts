// The cover over the game while a jump is on its way (#223): the core's own picture at the press,
// or a plain one when none comes in PICTURE_MS. Under it the game is silent and runs without the
// speed cap; it goes at the first drawn frame after the turn stands, and the sound and the cap come
// back with it. The elements, the sound and the clock come in as parameters.

/** As long as a press waits for the core's picture. */
export const PICTURE_MS = 500
/** How often the cover silences the game again: a game that has just started has new sound. */
const RUSH_MS = 250

export interface CoverPage {
  /** The core's picture now; refused before the game runs. */
  picture: () => Promise<Uint8Array>
  show: (picture: Uint8Array | undefined) => void
  hide: () => void
  /** Silences the game and lifts its speed cap; safe to call again. */
  rush: () => void
  /** The sound back to the visitor's volume, the cap back to what its box says. */
  calm: () => void
  /** Lets a game that the emulator's own pause stopped run on. */
  resume: () => void
  repeat: (tick: () => void, ms: number) => () => void
  wait: (ms: number) => Promise<void>
  /** Calls `then` at the next drawn frame. */
  drawn: (then: () => void) => void
}

export interface Cover {
  /** Resolves once the cover lies over the game, at once when it does already. */
  draw: () => Promise<void>
  lift: () => void
}

class Curtain implements Cover {
  /** Stops the repeats; set while the cover is on the page. */
  private stop: (() => void) | undefined
  private drawing: Promise<void> | undefined
  /** Counts the draws and lifts, so a lift that a newer one overtook is left. */
  private moves = 0
  /** Counts the times the cover went, so a picture that comes after that is left. */
  private gone = 0
  private readonly page: CoverPage

  constructor(page: CoverPage) {
    this.page = page
  }

  draw = () => {
    this.moves += 1
    this.page.resume()
    this.drawing ??= this.cover()
    return this.drawing
  }

  private async cover(): Promise<void> {
    const { page } = this
    const gone = this.gone
    page.rush()
    this.stop = page.repeat(page.rush, RUSH_MS)
    const none = page.wait(PICTURE_MS).then(() => undefined)
    const picture = await Promise.race([page.picture().catch(() => undefined), none])
    if (gone === this.gone) page.show(picture)
  }

  lift = () => {
    if (this.stop === undefined) return
    const move = ++this.moves
    this.page.drawn(() => {
      if (move !== this.moves) return
      this.stop?.()
      this.stop = undefined
      this.drawing = undefined
      this.gone += 1
      this.page.hide()
      this.page.calm()
    })
  }
}

/** The page's cover. */
export function cover(page: CoverPage): Cover {
  return new Curtain(page)
}
