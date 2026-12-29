// A running battle as a Gen 5 replay (#177). Both parties are fixed at the battle's first menu
// (live-party.ts), and so is their order: the player's as Showdown's request lists them, the foe's
// leads first, then Team Preview's order. The player's Pokémon play on their real maximum HP, the
// foe's on HP_SCALE (live-hp a). The page builds the replay again after each new part of the log;
// the blocks the game played already must stay as they were, so `newBlocks` gives the ones past
// them and stops by name where one changed. Black 2 follows Gen 5 singles and doubles (#199) with
// Team Preview (D12); live-random.ts starts a battle of a random format, which has none (#269).
// Pure: every number of the game comes in from build/gen5/bw2.json.
import type { Protocol } from '@pkmn/protocol'

import { type Member, membersOf } from '../../live/truth.ts'
import type { BattleScript } from '../../script/events.ts'
import { HP_SCALE } from '../../script/hp-scale.ts'
import { logLines } from '../../script/lines.ts'
import type { TeamMember } from '../../script/types.ts'
import { shownAbilities } from './live-abilities.ts'
import { type LiveNumbers, liveTeams } from './live-party.ts'
import { LiveRefusalError } from './live-refusal.ts'
import { baseSpecie } from './names.ts'
import { ownIllusion } from './own-illusion.ts'
import type { PartyMon } from './party-mon.ts'
import { type Gen5Block, type Gen5Replay, replayOf, type ReplayNumbers } from './replay.ts'
import type { PartyStart } from './slots.ts'
import type { Teams } from './teams.ts'

/** The one generation Black 2 follows live (D12). */
const LIVE_GEN = 5

/** What a live battle fixes at its first menu: the battle room's ID, which picks the background
 * among those of the battle's format (#222), both parties with their fallbacks, the player's
 * members as the request lists them, and how the parties start. The player's order there is the
 * one the log shows by then (`partiesAt`). */
export interface LiveStart {
  readonly id: string
  readonly teams: Teams
  readonly members: readonly Member[]
  readonly parties: PartyStart
}

const baseOf = (species: string): string => baseSpecie(species).name

/** The team index of each member of the far `party`, matched by base species in team order;
 * throws by name on a member the log's team lacks. */
function farOrder(script: BattleScript, party: readonly PartyMon[]): number[] {
  const left: (string | undefined)[] = script.teams.far.map(({ species }) => baseOf(species))
  return party.map(({ species }) => {
    const index = left.indexOf(baseOf(species))
    if (index === -1) throw new Error(`the log’s far team holds no ${species}`)
    left[index] = undefined
    return index
  })
}

/** How a member of the log's near team matches one of the player's, the surest way first. A member
 * the log has not sent in yet has only what Team Preview shows, its gender and its level among it;
 * one that came in has the name the true log gives it (true-log.ts). */
const isSame = ({ mon }: Member, { species, gender, level }: TeamMember): boolean =>
  baseOf(mon.speciesForme) === baseOf(species) &&
  (mon.gender === 'N' ? undefined : mon.gender) === gender &&
  mon.level === level
const MATCHES: readonly ((own: Member, shown: TeamMember) => boolean)[] = [
  (own, shown) => own.ident === shown.name && isSame(own, shown),
  isSame,
  ({ mon }, { species }) => baseOf(mon.speciesForme) === baseOf(species),
]

/** The team index of each of the player's `members` in `script`. Two alike that the log has not
 * sent in yet look the same there; the first one that comes in takes the first place, and no event
 * names the other before. Throws by name on a member the log's team lacks. */
function nearOrder(script: BattleScript, members: readonly Member[]): number[] {
  const { near } = script.teams
  const order = new Map<Member, number>()
  const taken = new Set<number>()
  for (const matches of MATCHES) {
    for (const own of members.filter((one) => !order.has(one))) {
      const index = near.findIndex((shown, at) => !taken.has(at) && matches(own, shown))
      if (index === -1) continue
      order.set(own, index)
      taken.add(index)
    }
  }
  return members.map((own) => {
    const index = order.get(own)
    if (index === undefined) throw new Error(`the log’s near team holds no ${own.mon.speciesForme}`)
    return index
  })
}

/** How the parties of a live battle's `start` stand in `script`'s teams: two alike take their
 * places in the log's team as they come in, so the near order follows the script. */
export const partiesAt = (
  script: BattleScript,
  { parties, members }: Pick<LiveStart, 'parties' | 'members'>,
): PartyStart => ({
  ...parties,
  order: { near: nearOrder(script, members), far: parties.order.far },
})

/** Throws by its kind on a battle of another generation than Gen 5. */
export function checkLiveGen({ gen }: BattleScript): void {
  if (gen === LIVE_GEN) return
  throw new LiveRefusalError(`a live battle of Gen ${String(gen)}`, { kind: 'gen', gen })
}

/** The start of the battle `id` with `teams`, the foe's in the order of the team indices `far`. */
export function startOf(
  script: BattleScript,
  { side }: Protocol.MoveRequest,
  { id, teams, far }: Pick<LiveStart, 'id' | 'teams'> & { readonly far: readonly number[] },
): LiveStart {
  const members = membersOf(side.pokemon)
  return {
    id,
    teams,
    members,
    parties: {
      order: { near: nearOrder(script, members), far },
      maxHp: { near: side.pokemon.map(({ maxhp }) => maxhp), far: far.map(() => HP_SCALE) },
    },
  }
}

/** The start of a live battle from its battle script and the player's first request for a move.
 * Throws by name on a battle of another generation than Gen 5, on a battle with no Team Preview,
 * which live-random.ts starts, and on a player's member Black 2 cannot follow (live-party.ts). */
export function liveStart(
  script: BattleScript,
  request: Protocol.MoveRequest,
  numbers: LiveNumbers,
  id: string,
): LiveStart {
  checkLiveGen(script)
  const teams = liveTeams(script, request, numbers)
  return startOf(script, request, { id, teams, far: farOrder(script, teams.parties.far) })
}

/** No send-in under another's name. */
const NO_POSES: ReadonlyMap<number, string> = new Map()

/** The Gen 5 replay of a live battle's script so far, on the parties of its `start`; a foe's
 * Pokémon that holds no ability there takes the one the log shows before its first pop-up
 * (live-abilities.ts), and one that uses Imprison the moves the log shows (shown-moves.ts).
 * `script` is the true log's, and `poses` the names Showdown shows the player's own Zoroark by
 * (true-log.ts). Throws by name as the replay's body does (replay.ts). */
export function buildLiveReplay(
  script: BattleScript,
  numbers: ReplayNumbers,
  start: LiveStart,
  poses: ReadonlyMap<number, string> = NO_POSES,
): Gen5Replay {
  const { teams } = start
  const parties = partiesAt(script, start)
  const { illusions, rows } = ownIllusion(script, parties.order.near, {
    members: start.members,
    poses,
  })
  return replayOf(script, numbers, {
    id: start.id,
    teams,
    rows,
    // The player's own HP are the request's, which the near box shows (#177).
    hpNumbers: 'shown',
    start: { ...parties, illusions, farMoves: teams.parties.far.map(({ moves }) => moves) },
    abilities: shownAbilities(script, teams.parties.far, parties, numbers.battle),
  })
}

/** The lines of `script` where the game disguises the player's own Zoroark as the log shows it
 * (`shown`, a send-in) and where it plays the end of that disguise (`ended`), the way
 * `buildLiveReplay` builds them: a line the game shows another way has a row and is in neither. */
export function ownDisguises(
  script: BattleScript,
  start: LiveStart,
  poses: ReadonlyMap<number, string> = NO_POSES,
): { shown: readonly number[]; ended: readonly number[] } {
  const near = partiesAt(script, start).order.near
  const { shown, ended } = ownIllusion(script, near, { members: start.members, poses })
  return { shown, ended }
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
