// The status line of Emerald's live play (#193, #247): which line stands, the one that stands under
// the line of a pick on Showdown, the one of the open menu, which goes with that menu, and the one
// that a Cancel on Showdown put the line of its own over (#260). The player (emerald-play.ts)
// decides what to say.
import type { LiveStream } from '../../gen3/live'
import type { PickPlace } from '../../live/own-pick'
import { PICK_LINES, SENT_LINE, UNDONE_LINE, wayLines } from '../practice/live-said'
import { EMERALD } from './emerald-words'

/** The lines of a pick that stands while Emerald is not at the battle yet. */
const WAY = wayLines('Emerald')

/** The lines while the game goes to the battle's turn out of sight. */
const ON_THE_WAY: ReadonlySet<string> = new Set([EMERALD.catchingUp, EMERALD.catchingUpWaits])

/** The line once the game has played all of a stream in sight. */
function playedLine(ended: boolean, waits: boolean, plays: string): string {
  if (ended) return EMERALD.ended
  return waits && plays === EMERALD.playing ? EMERALD.waits : plays
}

/** The line while the game plays `stream` so far, with `going` the turn it goes to out of sight,
 * `plays` for a turn in sight and `played` the instructions it has played. A stream that ends with
 * PART_END waits for the other player's pick (#265), and one that ends the battle is over. In sight
 * the line says so once the game has played all of it, so that it gives no KO away while the move
 * still plays (#271). A battle that is over says so at once while the game is on its way, since no
 * pick is left to make. */
export function playingLine(
  stream: LiveStream | undefined,
  going: number | undefined,
  plays: string,
  played: number,
): string {
  const ended = stream?.ended === true
  const waits = stream?.whole.at(-1)?.op === 'partEnd'
  if (going === undefined)
    return played >= (stream?.whole.length ?? Infinity) ? playedLine(ended, waits, plays) : plays
  if (ended) return EMERALD.ended
  return waits ? EMERALD.catchingUpWaits : EMERALD.catchingUp
}

export class StatusLine {
  /** The line written last, the one that stands without a pick on Showdown, and the open menu's. */
  private line: string | undefined
  private under: string = EMERALD.playing
  private menuLine: string | undefined
  /** Whether the game started at turn 1 and no menu of it has come yet, and the line of a pick on
   * Showdown written last, with its place. */
  private starting = false
  private ownSaid: string | undefined
  private ownPlace: PickPlace = 'showdown'
  /** What a refused Cancel brings back. */
  private beforeUndone: string | undefined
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

  /** The line of a pick on Showdown made at `place`. A game on its way has no menu, so no pick
   * there replaces it, and it says why the pick waits. */
  private ownLine(place: PickPlace): string {
    this.ownPlace = place
    if (ON_THE_WAY.has(this.under)) this.ownSaid = WAY[place].catching
    else if (this.starting) this.ownSaid = WAY[place].starting
    else this.ownSaid = PICK_LINES[place].menu
    return this.ownSaid
  }

  /** Writes `line`, or the line of a pick on Showdown over it while one is `owned`: its place. */
  tell(line: string, owned: PickPlace | undefined): void {
    this.under = line
    if (line === EMERALD.starting) this.starting = true
    this.say(owned ? this.ownLine(owned) : line)
  }

  /** Puts the line of a pick on Showdown over the one that stands, or takes it away. */
  own(owned: PickPlace | undefined): void {
    if (owned) this.say(this.ownLine(owned))
    else if (this.line === this.ownSaid) this.say(this.under)
  }

  /** The pick of the game went out. */
  sent(): void {
    if (this.line === UNDONE_LINE) this.beforeUndone = SENT_LINE
    else this.say(SENT_LINE)
  }

  /** Says where to pick again while the game's pick is `undone` on Showdown. A refused Cancel
   * brings back what stood, unless another line replaced this one. */
  takenBack(undone: boolean): void {
    if (undone && this.line !== UNDONE_LINE) {
      this.beforeUndone = this.line
      this.say(UNDONE_LINE)
    } else if (!undone && this.line === UNDONE_LINE) this.say(this.beforeUndone ?? this.under)
  }

  /** The game shows its opening, or the turn it went to, so the line of its start gives way to
   * `line`, which says whether the battle is over by now. A game that has played up to a wait or
   * the end takes that `line` in place of the line of a turn in sight. */
  opens(line: string, owned: PickPlace | undefined): void {
    const stands =
      this.under === EMERALD.playing && (line === EMERALD.waits || line === EMERALD.ended)
    if (!stands && this.under !== EMERALD.starting && !ON_THE_WAY.has(this.under)) return
    this.tell(line, owned)
  }

  /** A menu opened, with its own line or the one that says where to pick. */
  opened(line: string, owned: PickPlace | undefined): void {
    this.menuLine = line
    this.starting = false
    this.tell(line, owned)
  }

  /** The menu closed, or its pick was handed out, and what its line asked for goes with it. */
  left(): void {
    // A first menu left behind ends the start: a pick's line that says it is written anew.
    const started = this.starting && this.line === this.ownSaid
    this.starting = false
    if (started) this.say(this.ownLine(this.ownPlace))
    if (this.under === this.menuLine) this.under = EMERALD.playing
    if (this.line !== undefined && this.line === this.menuLine) this.say(EMERALD.playing)
  }

  /** The pick that went out was refused. */
  refused(): void {
    if (this.line === SENT_LINE || this.line === UNDONE_LINE) this.say(EMERALD.playing)
  }
}
