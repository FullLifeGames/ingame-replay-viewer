// The line directly above the game in live play (#185): a stop, or the wait after a pick that went
// to Showdown. A pick counts as sent once the add-on says so, and only while its turn has not
// reached the game. While a pick made among Showdown's own buttons answers the open request (#247),
// the line says that.
import { OWN_LINE, SENT_LINE } from './live-words.ts'

export class AboveGame {
  /** The press of the game's last pick, until the game goes on. */
  private press: number | undefined
  /** The line is the one of a pick on Showdown. */
  private showsOwn = false
  private halted = false
  private readonly write: (line: string) => void
  private readonly owned: () => boolean

  /** `owned` says whether a pick on Showdown answers the open request. */
  constructor(write: (line: string) => void, owned: () => boolean) {
    this.write = write
    this.owned = owned
  }

  /** The game handed out the pick `press`. */
  picked(press: number): void {
    this.press = press
  }

  /** The add-on sent the pick `press` to Showdown. */
  sent(press: number): void {
    if (press !== this.press) return
    this.showsOwn = false
    this.write(SENT_LINE)
  }

  /** A pick on Showdown came or went: the line follows, over no stop. */
  own(): void {
    if (!this.halted && (this.showsOwn || this.owned())) this.rest()
  }

  /** The game goes on: more blocks, a menu or the end. */
  clear(): void {
    this.press = undefined
    this.rest()
  }

  stopped(sentence: string): void {
    this.press = undefined
    this.halted = true
    this.write(sentence)
  }

  /** The line with no pick of the game's on its way. */
  private rest(): void {
    this.showsOwn = this.owned()
    this.write(this.showsOwn ? OWN_LINE : '')
  }
}
