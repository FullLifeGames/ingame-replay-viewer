// A test replay as the Gen 5 page plays it (#111): the replay JSON read, its battle script built,
// the Gen 5 replay of src/gen5/backend/, the battle's end and the log by line. The page's one
// importer of src/script/build.ts, which plain Node cannot load (src/script/ imports without file
// extensions), so it lives where Vite bundles it. A reader's error passes on by its message.
import { blockTurns, lastTurnOf } from '../../gen5/backend/block-turns.ts'
import { type ReplayEnd, replayEnd } from '../../gen5/backend/end.ts'
import { buildGen5Replay, type Gen5Replay, type ReplayNumbers } from '../../gen5/backend/replay.ts'
import { buildBattleScript } from '../../script/build.ts'
import { readLines } from '../../script/lines.ts'
import { type Replay, readReplay } from '../../script/replay.ts'
import type { Player, Side } from '../../script/types.ts'
import { playersOf, type Ratings, ratingsOf } from '../sides.ts'

export interface LoadedReplay {
  replay: Gen5Replay
  end: ReplayEnd
  /** The battle log by script line, counted from 0. */
  lines: readonly string[]
  /** The turn of each block, in the blocks' order (#220). */
  turns: readonly number[]
  /** The battle's last turn, for the turn field (#223). */
  lastTurn: number
  /** The players by side, as the log's intro names them, and their ratings (#216). */
  players: Readonly<Record<Side, string>>
  ratings?: Ratings
}

/** A replay's JSON read, with the generation of its battle, by which the page refuses a link
 * before a dump (#220), and its last turn (#223). Throws by name on JSON that holds no replay. */
export function replayOfJson(json: unknown): { replay: Replay; gen: number; lastTurn: number } {
  const replay = readReplay(json)
  const script = buildBattleScript(replay.log)
  return { replay, gen: script.gen, lastTurn: lastTurnOf(script) }
}

/** The Gen 5 replay, the battle's end and the log's lines of a test replay's JSON, with the
 * player `near` on the near side (#220). */
export function loadReplay(
  json: unknown,
  numbers: ReplayNumbers,
  near: Player = 'p1',
): LoadedReplay {
  const { id, log } = readReplay(json)
  const script = buildBattleScript(log, near)
  const replay = buildGen5Replay(script, numbers, id)
  const ratings = ratingsOf(script.events)
  return {
    replay,
    end: replayEnd(script),
    lines: readLines(log).map((line) => line.text),
    turns: blockTurns(script, replay.blocks),
    lastTurn: lastTurnOf(script),
    players: playersOf(script.events),
    ...(ratings === undefined ? {} : { ratings }),
  }
}
