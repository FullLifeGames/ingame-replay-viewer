// The status line of Emerald's live play (#193, #247): which line stands, the one that stands under
// the line of a pick on Showdown, and the one of the open menu, which goes with that menu. The
// player (emerald-play.ts) decides what to say.
import { OWN_LINE, OWN_WAITS, SENT_LINE } from '../practice/live-said'
import { EMERALD } from './emerald-words'

export class StatusLine {
  /** The line written last, the one that stands without a pick on Showdown, and the open menu's. */
  private line: string | undefined
  private under: string = EMERALD.playing
  private menuLine: string | undefined
  private readonly write: (line: string) => void

  constructor(write: (line: string) => void) {
    this.write = write
  }

  /** Writes a new line once, so a line the page wrote since stays until the next one. */
  say(line: string): void {
    if (line === this.line) return
    this.line = line
    this.write(line)
  }

  /** Writes the next line even if it is the last one again: the page wrote over it. */
  forget(): void {
    this.line = undefined
  }

  /** The line of a pick on Showdown. A game that catches up has no menu, so no pick there replaces
   * it. */
  private get ownLine(): string {
    return this.under === EMERALD.catchingUp ? OWN_WAITS : OWN_LINE
  }

  /** Writes `line`, or the line of a pick on Showdown over it while one is `owned`. */
  tell(line: string, owned: boolean): void {
    this.under = line
    this.say(owned ? this.ownLine : line)
  }

  /** Puts the line of a pick on Showdown over the one that stands, or takes it away. */
  own(owned: boolean): void {
    if (owned) this.say(this.ownLine)
    else if (this.line === this.ownLine) this.say(this.under)
  }

  /** The game shows its opening, or the turn it went to, so the line of its start goes. */
  opens(owned: boolean): void {
    if (this.under !== EMERALD.starting && this.under !== EMERALD.catchingUp) return
    this.tell(EMERALD.playing, owned)
  }

  /** A menu opened, with a line of its own or none. */
  opened(line: string | undefined, owned: boolean): void {
    this.menuLine = line
    this.tell(line ?? EMERALD.playing, owned)
  }

  /** The menu closed, and what its line asked for with it. */
  left(): void {
    if (this.under === this.menuLine) this.under = EMERALD.playing
    if (this.line !== undefined && this.line === this.menuLine) this.say(EMERALD.playing)
  }

  /** The pick that went out was refused. */
  refused(): void {
    if (this.line === SENT_LINE) this.say(EMERALD.playing)
  }
}
