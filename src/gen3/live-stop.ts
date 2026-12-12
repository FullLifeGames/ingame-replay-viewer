// Why Emerald stops following a live battle it plays (#192): the game's party and Showdown's
// request disagree. The sentence reaches the page, so it says what happened in plain words.
import { Gen3Error } from './errors'

/** What the two parties hold at the place the player picked. */
export interface PartyStop {
  /** The base species the game's party holds at the picked slot. */
  readonly game: string
  /** The base species the request holds at the row the follower gave. */
  readonly showdown: string
}

/** The stop of a live battle whose party the game and Showdown hold in two orders. */
export class LiveStopError extends Gen3Error {
  override name = 'LiveStopError'
  readonly stop: PartyStop

  constructor(stop: PartyStop) {
    super(`The game picked ${stop.game}, but Showdown holds ${stop.showdown} at that place.`)
    this.stop = stop
  }
}
