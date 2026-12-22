// A replay on its way into the game: its battle script and instruction stream, and the list of
// what the game does not show (plan "No silent drops"): the battle script's dropped lines and the
// backend's fallbacks, by log line. The names of the two players and the teams of Team Preview
// come from the battle script too, and the sets of open team sheets (#168).
import { buildGen3Stream, type Gen3Stream } from '../gen3/backend'
import { showsInPlace } from '../gen3/fallbacks'
import { buildBattleScript } from '../script/build'
import type { ScriptEvent } from '../script/events'
import { readLines } from '../script/lines'
import { readReplay, type Replay } from '../script/replay'
import type { Player, Preview, Sheets, Side } from '../script/types'
import { droppedRow, fallbackRow, inLineOrder, type NotShownRow } from './not-shown-list'

export type Ratings = Readonly<Partial<Record<Side, number>>>

export interface ReplayStream {
  readonly replay: Replay
  readonly stream: Gen3Stream
  /** The player on the near side. */
  readonly near: Player
  /** The players by side, as the log's intro names them. */
  readonly players: Readonly<Record<Side, string>>
  /** The ratings of the intro by side (#216); absent for a log without any. */
  readonly ratings?: Ratings
  /** Both teams of Team Preview, for a log that holds it (#87). */
  readonly preview?: Preview
  /** The sets of each side that showed an open team sheet (#168). */
  readonly sheets?: Sheets
}

/**
 * The instruction stream of a replay read from JSON or from a saved file (#56), with the player
 * `near` on the near side (#215). A `ScriptError` or `Gen3Error` passes through with its message.
 */
export function streamOfLoaded(replay: Replay, near: Player = 'p1'): ReplayStream {
  const script = buildBattleScript(replay.log, near)
  const { preview, sheets } = script
  const ratings = ratingsOf(script.events)
  return {
    replay,
    near,
    stream: buildGen3Stream(script, { id: replay.id }),
    players: playersOf(script.events),
    ...(ratings === undefined ? {} : { ratings }),
    ...(preview === undefined ? {} : { preview }),
    ...(sheets === undefined ? {} : { sheets }),
  }
}

/**
 * The first name the battle script's `player` events give each side. The backend refuses a log
 * that names no player for a side, so a stream always carries both names.
 */
function playersOf(events: readonly ScriptEvent[]): Record<Side, string> {
  const players: Record<Side, string> = { near: '', far: '' }
  for (const event of events.toReversed()) {
    if (event.kind === 'player') players[event.side] = event.name
  }
  return players
}

/** The first rating each side's `player` events give, so a later line without one keeps it. */
function ratingsOf(events: readonly ScriptEvent[]): Ratings | undefined {
  const ratings: Partial<Record<Side, number>> = {}
  for (const event of events) {
    if (event.kind === 'player' && event.rating !== undefined) ratings[event.side] ??= event.rating
  }
  return Object.keys(ratings).length === 0 ? undefined : ratings
}

/** The instruction stream of a parsed replay JSON; a `ReplayError` passes through as well. */
export function streamOfReplay(json: unknown): ReplayStream {
  return streamOfLoaded(readReplay(json))
}

/** Every dropped line and fallback of `stream`, in log order. */
export function notShown(replay: Replay, stream: Gen3Stream): NotShownRow[] {
  const lines = readLines(replay.log)
  return inLineOrder(
    stream.dropped.map(droppedRow),
    stream.fallbacks.map((fallback) =>
      fallbackRow(fallback, lines[fallback.line]?.text, showsInPlace(fallback)),
    ),
  )
}
