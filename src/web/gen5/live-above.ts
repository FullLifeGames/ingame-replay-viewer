// The line directly above the game in live play (#185): a stop, the wait after a pick that went to
// Showdown, or the wait for the other player's next Pokémon (#267). A pick counts as sent once the
// add-on says so, and only while its turn has not reached the game. While a pick made among
// Showdown's own buttons answers the open request (#247), the line says that, and while Black 2
// starts or catches up it says so in place of the other player. A pick from before a
// reload may have been the game's, so its line names no place (#270). Once the player took
// the game's pick back with Showdown's Cancel, the line says where to pick again (#260), and a
// refused Cancel brings the line of the sent pick back. The player says when the game stands still
// at the other player's pick, and that line goes once it no longer does.
import { ownStands, type PickPlace } from '../../live/own-pick.ts'
import { PICK_LINES, type PickWay } from '../practice/live-said.ts'
import { BLACK2_WAY, PICK_WAITS, SENT_LINE, UNDONE_LINE } from './live-words.ts'

/** The IDs of the open request and of the one that the game's last pick answered. */
interface Requests {
  readonly open: number | undefined
  readonly handed: number | undefined
  /** Whether no pick in the game can replace one on Showdown: at Team Preview, where no lead is
   * picked in it, and before the game has its file. */
  readonly waitsOnly: boolean
  /** Why the game is not at the battle yet, or nothing once it is. */
  readonly way?: PickWay | undefined
}

export class AboveGame {
  /** The press of the game's last pick, until the game goes on, and whether the add-on sent it. */
  private press: number | undefined
  private wasSent = false
  /** The requests that a pick on Showdown answers, with its place, and whose pick a Cancel there
   * took back. */
  private ownRequest: number | undefined
  private ownPlace: PickPlace = 'showdown'
  private undoneRequest: number | undefined
  /** Whether the game stands still while the other player picks a Pokémon. */
  private standing = false
  /** The line as it stands. */
  private shown = ''
  private halted = false
  private readonly write: (line: string) => void
  private readonly requests: () => Requests

  constructor(write: (line: string) => void, requests: () => Requests) {
    this.write = write
    this.requests = requests
  }

  /** The game handed out the pick `press`. */
  picked(press: number): void {
    this.press = press
    this.wasSent = false
  }

  /** The add-on sent the pick `press` to Showdown. */
  sent(press: number): void {
    if (press !== this.press) return
    this.wasSent = true
    this.show(this.line())
  }

  /** A pick that the game did not hand out came or went; `place` says where it was made. */
  own(request: number | undefined, place: PickPlace = 'showdown'): void {
    this.ownRequest = request
    this.ownPlace = place
    this.follow()
  }

  /** The player took a pick back on Showdown, or Showdown refused that or took a new pick. */
  undone(request: number | undefined): void {
    this.undoneRequest = request
    this.follow()
  }

  /** The game stands still at the other player's pick, or no longer does. */
  waits(standing: boolean): void {
    this.standing = standing
    this.follow()
  }

  /** The game goes on: more blocks, a menu or the end. */
  clear(): void {
    this.press = undefined
    this.wasSent = false
    this.standing = false
    this.show(this.line())
  }

  stopped(sentence: string): void {
    this.press = undefined
    this.halted = true
    this.show(sentence)
  }

  /** The line follows what the player does on Showdown, over no stop. */
  private follow(): void {
    const line = this.line()
    if (!this.halted && line !== this.shown) this.show(line)
  }

  private line(): string {
    const { open, handed, waitsOnly, way } = this.requests()
    const { undoneRequest: undone } = this
    if (undone !== undefined && undone === open && undone === handed) return UNDONE_LINE
    if (this.wasSent) return SENT_LINE
    if (ownStands(this.ownRequest, open, handed)) {
      if (way) return BLACK2_WAY[this.ownPlace][way]
      return PICK_LINES[this.ownPlace][waitsOnly ? 'waits' : 'menu']
    }
    return this.standing ? PICK_WAITS : ''
  }

  private show(line: string): void {
    this.shown = line
    this.write(line)
  }
}
