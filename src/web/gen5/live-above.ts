// The line directly above the game in live play (#185): a stop, or the wait after a pick that went
// to Showdown. A pick counts as sent once the add-on says so, and only while its turn has not
// reached the game.
import { SENT_LINE } from './live-words.ts'

export class AboveGame {
  /** The press of the game's last pick, until the game goes on. */
  private press: number | undefined
  private readonly write: (line: string) => void

  constructor(write: (line: string) => void) {
    this.write = write
  }

  /** The game handed out the pick `press`. */
  picked(press: number): void {
    this.press = press
  }

  /** The add-on sent the pick `press` to Showdown. */
  sent(press: number): void {
    if (press === this.press) this.write(SENT_LINE)
  }

  /** The game goes on: more blocks, a menu or the end. */
  clear(): void {
    this.press = undefined
    this.write('')
  }

  stopped(sentence: string): void {
    this.press = undefined
    this.write(sentence)
  }
}
