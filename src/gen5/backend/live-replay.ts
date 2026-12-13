// A running battle as a Gen 5 replay (#177). Both parties are fixed at the battle's first menu
// (live-party.ts), and so is their order: the player's as Showdown's request lists them, the foe's
// lead first, then Team Preview's order. The player's Pokémon play on their real maximum HP, the
// foe's on HP_SCALE (live-hp a). The page builds the replay again after each new part of the log;
// the blocks the game played already must stay as they were, so `newBlocks` gives the ones past
// them and stops by name where one changed. Black 2 follows Gen 5 singles with Team Preview alone
// (D12). Pure: every number of the game comes in from build/gen5/bw2.json.
import type { Protocol } from '@pkmn/protocol'

import type { BattleScript } from '../../script/events.ts'
import { HP_SCALE } from '../../script/hp-scale.ts'
import { logLines } from '../../script/lines.ts'
import type { Side } from '../../script/types.ts'
import { shownAbilities } from './live-abilities.ts'
import { type LiveNumbers, liveTeams } from './live-party.ts'
import { LiveRefusalError } from './live-refusal.ts'
import { baseSpecie } from './names.ts'
import type { PartyMon } from './party-mon.ts'
import { type Gen5Block, type Gen5Replay, replayOf, type ReplayNumbers } from './replay.ts'
import type { PartyStart } from './slots.ts'
import type { Teams } from './teams.ts'

/** The one generation Black 2 follows live (D12). */
const LIVE_GEN = 5

/** What a live battle fixes at its first menu: the battle room's ID, which picks the background,
 * both parties with their fallbacks, and how the parties start. */
export interface LiveStart {
  readonly id: string
  readonly teams: Teams
  readonly parties: PartyStart
}

/** The team index of each member of `party` on `side`, matched by base species in team order;
 * throws by name on a member the log's team lacks. */
function orderOf(script: BattleScript, side: Side, party: readonly PartyMon[]): number[] {
  const left: (string | undefined)[] = script.teams[side].map(
    ({ species }) => baseSpecie(species).name,
  )
  return party.map(({ species }) => {
    const index = left.indexOf(baseSpecie(species).name)
    if (index === -1) throw new Error(`the log’s ${side} team holds no ${species}`)
    left[index] = undefined
    return index
  })
}

/** The turn a battle script stands at: its last turn line's number, 0 before turn 1. */
const turnOf = ({ events }: BattleScript): number =>
  events.findLast((event) => event.kind === 'turn')?.number ?? 0

/** The start of a live battle from its battle script and the player's first request for a move.
 * Throws by name on a battle of another generation than Gen 5, on a double, on a battle past turn
 * 1 (D5), on a battle with no Team Preview and on a player's member Black 2 cannot follow
 * (live-party.ts). */
export function liveStart(
  script: BattleScript,
  request: Protocol.MoveRequest,
  numbers: LiveNumbers,
  id: string,
): LiveStart {
  if (script.doubles !== undefined) throw new LiveRefusalError('a live double', { kind: 'double' })
  if (script.gen !== LIVE_GEN) {
    const { gen } = script
    throw new LiveRefusalError(`a live battle of Gen ${String(gen)}`, { kind: 'gen', gen })
  }
  const turn = turnOf(script)
  if (turn > 1)
    throw new LiveRefusalError(`a live battle at turn ${String(turn)}`, { kind: 'turn', turn })
  const teams = liveTeams(script, request, numbers)
  const { near, far } = teams.parties
  return {
    id,
    teams,
    parties: {
      order: { near: orderOf(script, 'near', near), far: orderOf(script, 'far', far) },
      maxHp: { near: request.side.pokemon.map(({ maxhp }) => maxhp), far: far.map(() => HP_SCALE) },
    },
  }
}

/** The Gen 5 replay of a live battle's script so far, on the parties of its `start`; a foe's
 * Pokémon that holds no ability there takes the one the log shows before its first pop-up
 * (live-abilities.ts). Throws by name as the replay's body does (replay.ts). */
export function buildLiveReplay(
  script: BattleScript,
  numbers: ReplayNumbers,
  start: LiveStart,
): Gen5Replay {
  const { far } = start.teams.parties
  return replayOf(script, numbers, {
    id: start.id,
    teams: start.teams,
    leads: [],
    start: start.parties,
    abilities: shownAbilities(script, far, start.parties, numbers.battle),
  })
}

/** What the game plays of a block: its name, its commands and its page. */
const playedOf = ({ name, commands, print }: Gen5Block): string =>
  JSON.stringify({ name, commands, print })

/** The blocks of `built` past the `played` ones, which must open it unchanged by name, commands
 * and page. Throws by the first played block that `built` changes or lacks, with its lines. */
export function newBlocks(
  played: readonly Gen5Block[],
  built: readonly Gen5Block[],
): readonly Gen5Block[] {
  played.forEach((block, at) => {
    const now = built[at]
    if (now !== undefined && playedOf(now) === playedOf(block)) return
    const how = now === undefined ? 'no longer holds' : 'changed'
    throw new Error(
      `the log ${how} block ${block.name} (${logLines(block.lines)}), which Black 2 played already`,
    )
  })
  return built.slice(played.length)
}
