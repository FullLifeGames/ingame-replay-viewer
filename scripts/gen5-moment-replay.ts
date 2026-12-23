// A test replay's teams and trainer names for the moment script's direct start (#106): the replay
// from test/fixtures/replays/, its doubles/ folder (#167) or a census replay from
// test/fixtures/gen5-census/, its battle
// script, the Gen 5 replay of src/gen5/backend/ and both parties sealed as the park writes them.
// With a hand scene's `turns` the log keeps the replay's lines before its first turn and plays
// those turns (gen5-moment-hits.ts' `handLog`, #107, #108), and the run writes the replay's blocks
// and checks the party orders the writer keeps after each event (gen5-moment-party.ts). It keeps
// the log by line and the battle's end (src/gen5/backend/end.ts) for the log of a whole replay's
// run (scripts/gen5-replay.ts, #110). src/script/ imports without file extensions, as the page's
// bundler resolves it, so gen5-moment-team.ts loads this module through Vite's module runner (D11),
// not with plain Node.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { blockTurns } from '../src/gen5/backend/block-turns.ts'
import { type ReplayEnd, replayEnd } from '../src/gen5/backend/end.ts'
import type { Gen5Fallback } from '../src/gen5/backend/fallbacks.ts'
import { type PartyOrders, writeScript } from '../src/gen5/backend/moves.ts'
import { sealParties, type WrittenSides } from '../src/gen5/backend/party-mon.ts'
import { buildGen5Replay, type Gen5Replay, type ReplayNumbers } from '../src/gen5/backend/replay.ts'
import type { PartySides } from '../src/gen5/direct-party.ts'
import type { ParkNames } from '../src/gen5/direct-park.ts'
import { pkmFormat } from '../src/gen5/pkm-members.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { readLines } from '../src/script/lines.ts'
import { readReplay } from '../src/script/replay.ts'
import type { MomentTeam } from './gen5-moment-args.ts'
import { handLog } from './gen5-moment-hits.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** What the park writes for a replay, and what the run logs of it. */
export interface ReplayTeam {
  /** The trainers' names, fitted to the font. */
  names: ParkNames
  /** The far trainer's class by name (#143). */
  opponentClass: string
  /** The background the park writes, from the replay's format and ID (#144, #222). */
  background: string
  /** Both parties sealed, in party order. */
  parties: PartySides
  /** Each Pokémon as written. */
  written: WrittenSides
  /** A line per name cut to its room in a Pokémon. */
  notes: string[]
  /** What the game shows other than the log says, in line order. */
  fallbacks: readonly Gen5Fallback[]
  /** The Gen 5 replay with its blocks; the hand team has none. */
  replay: Gen5Replay | undefined
  /** The turn of each of the replay's blocks, which a jump goes by (#223); none for the hand team. */
  turns: readonly number[]
  /** The backend's party orders after each event of the replay, in replay order; none for the
   * hand team. */
  orders: readonly PartyOrders[]
  /** The battle log by script line, counted from 0; none for the hand team. */
  lines: readonly string[]
  /** The battle's result and the messages after its last turn; none for the hand team. */
  end: ReplayEnd | undefined
}

type ReplayChoice = Omit<Extract<MomentTeam, { from: 'replay' }>, 'from'>

/** The file of the replay `id`: a test replay's, single or double, or a census replay's. */
function replayFile(id: string): string {
  const folders = [GEN5_PATHS.replays, GEN5_PATHS.doublesReplays, GEN5_PATHS.censusReplays]
  const found = folders.map((folder) => join(folder, `${id}.json`)).find((path) => existsSync(path))
  if (found === undefined) {
    const where =
      'test/fixtures/replays/, test/fixtures/replays/doubles/ or test/fixtures/gen5-census/'
    throw new Error(`no replay ${id} in ${where}`)
  }
  return found
}

/** The teams and trainer names of the test replay `id`, as the park writes them, with the hand
 * `turns` in place of its turns when given and the player `near` on the near side (#220). */
export function replayTeam(choice: ReplayChoice, numbers: ReplayNumbers): ReplayTeam {
  const { id, turns, near } = choice
  const json: unknown = JSON.parse(readFileSync(replayFile(id), 'utf8'))
  const { id: replayId, log } = readReplay(json)
  const played = turns ? handLog(log, turns) : log
  const script = buildBattleScript(played, near)
  const replay = buildGen5Replay(script, numbers, replayId)
  const { parties, notes } = sealParties(replay.parties, pkmFormat(numbers))
  return {
    names: replay.trainers,
    opponentClass: replay.opponentClass,
    background: replay.background,
    parties,
    written: replay.parties,
    notes,
    fallbacks: replay.fallbacks,
    replay,
    turns: blockTurns(script, replay.blocks),
    orders: writeScript(script, numbers).orders,
    lines: readLines(played).map((line) => line.text),
    end: replayEnd(script),
  }
}
