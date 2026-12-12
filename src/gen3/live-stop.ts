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

/** Why a battle cannot start live in Emerald: a double, or a log not at turn 1. */
export class LiveStartError extends Gen3Error {
  override name = 'LiveStartError'
}

/** Where the new translation parted from the one the game plays. */
export interface ChangeStop {
  /** The instruction's number in the translation, from 1. */
  readonly number: number
  readonly op: string
  readonly gone: boolean
}

/** The stop of a live battle whose log changed an instruction the game played already. */
export class LiveChangedError extends Gen3Error {
  override name = 'LiveChangedError'
  readonly stop: ChangeStop

  constructor(stop: ChangeStop) {
    const how = stop.gone ? 'dropped' : 'changed'
    super(
      `The log ${how} instruction ${String(stop.number)} (${stop.op}) after the game played it.`,
    )
    this.stop = stop
  }
}
