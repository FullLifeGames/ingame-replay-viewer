// The cover over the game while a jump is on its way (#223): the core's own picture at the press,
// or a plain one with words when none comes in PICTURE_MS. The cover waits until the browser has
// decoded its picture, and the game stays in sight meanwhile. A cover with a picture says its words
// once it has been up for SAY_MS, since a picture that stands for long looks like a frozen game.
// Another replay's turn goes under a plain cover from the start (#242), since a picture would show
// the battle that left. Under it the game is silent and runs without the speed cap; it goes at the first drawn frame
// after the turn stands, and the sound and the cap come back with it. Before the game runs it
// waits, so the emulator's loading bar and an error of its start stay in sight. The elements, the
// sound and the clock come in as parameters.

/** As long as a press waits for the core's picture. */
export const PICTURE_MS = 500
/** As long as the cover waits for the browser to decode a picture that came. */
export const DECODE_MS = 500
/** How long a cover with a picture is up before it says its words. */
export const SAY_MS = 2000
/** How often the cover silences the game again: a game that has just started has new sound. */
const RUSH_MS = 250

/** The page's parts of the cover; `Painted` is a picture that the browser can show at once. */
export interface CoverPage<Painted> {
  /** True once the emulator reported the game's start. */
  runs: () => boolean
  /** The core's picture now; refused before the game runs. */
  picture: () => Promise<Uint8Array>
  /** Decodes the core's picture; refused for bytes that are none. */
  decode: (png: Uint8Array) => Promise<Painted>
  /** The cover comes up with `picture`, and says `words` in its middle; none for an empty text. */
  show: (picture: Painted | undefined, words: string) => void
  /** New words for the cover that is up. */
  say: (words: string) => void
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
  /** Resolves once the cover lies over the game, at once when it does already or when the game
   * does not run yet. */
  draw: (words: string) => Promise<void>
  /** A plain cover with `words` at once, in place of a picture that is up or on its way; before
   * the game runs, as soon as it does. */
  blank: (words: string) => void
  lift: () => void
  /** Lets a game that EmulatorJS's own pause stopped run on, with no cover. */
  resume: () => void
  /** The game runs: draws the cover that was asked for before it did. */
  started: () => void
}

class Curtain<Painted> implements Cover {
  /** Stops the repeats; set while the cover is on the page. */
  private stop: (() => void) | undefined
  private drawing: Promise<void> | undefined
  /** Counts the draws and lifts, so a lift that a newer one overtook is left. */
  private moves = 0
  /** Counts the times the cover went, so a picture that comes after that is left. */
  private gone = 0
  private words = ''
  /** True for a cover without a picture, which shows the words. */
  private plain = false
  /** True once the cover with a picture has been up for SAY_MS. */
  private late = false
  /** The cover asked for before the game ran. */
  private wanted: 'picture' | 'plain' | undefined
  private readonly page: CoverPage<Painted>

  constructor(page: CoverPage<Painted>) {
    this.page = page
  }

  draw = (words: string) => {
    this.words = words
    if (!this.page.runs()) {
      this.wanted ??= 'picture'
      return Promise.resolve()
    }
    this.moves += 1
    if (this.plain || this.late) this.page.say(words)
    this.page.resume()
    this.drawing ??= this.cover()
    return this.drawing
  }

  blank = (words: string) => {
    this.words = words
    if (!this.page.runs()) {
      this.wanted = 'plain'
      return
    }
    this.moves += 1
    this.gone += 1
    this.plain = true
    this.page.resume()
    if (this.stop === undefined) this.hush()
    this.page.show(undefined, words)
    this.drawing = Promise.resolve()
  }

  private hush(): void {
    this.page.rush()
    this.stop = this.page.repeat(this.page.rush, RUSH_MS)
  }

  private async cover(): Promise<void> {
    const { page } = this
    const gone = this.gone
    this.hush()
    const png = await this.within(PICTURE_MS, page.picture())
    if (gone !== this.gone) return
    const picture = png && (await this.within(DECODE_MS, page.decode(png)))
    if (gone !== this.gone) return
    this.plain = picture === undefined
    page.show(picture, this.plain ? this.words : '')
    if (!this.plain) void this.sayLate(gone)
  }

  /** What `coming` gives within `ms`; undefined where it is refused or takes longer. */
  private within<Value>(ms: number, coming: Promise<Value>): Promise<Value | undefined> {
    const none = this.page.wait(ms).then(() => undefined)
    return Promise.race([coming.catch(() => undefined), none])
  }

  private async sayLate(gone: number): Promise<void> {
    await this.page.wait(SAY_MS)
    if (gone !== this.gone) return
    this.late = true
    this.page.say(this.words)
  }

  resume = () => {
    this.page.resume()
  }

  started = () => {
    const { wanted, words } = this
    this.wanted = undefined
    if (wanted === 'plain') this.blank(words)
    else if (wanted === 'picture') void this.draw(words)
  }

  lift = () => {
    this.wanted = undefined
    if (this.stop === undefined) return
    const move = ++this.moves
    this.page.drawn(() => {
      if (move !== this.moves) return
      this.stop?.()
      this.stop = undefined
      this.drawing = undefined
      this.plain = false
      this.late = false
      this.gone += 1
      this.page.hide()
      this.page.calm()
    })
  }
}

/** The page's cover. */
export function cover<Painted>(page: CoverPage<Painted>): Cover {
  return new Curtain(page)
}
