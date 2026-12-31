// A live battle of a random format (#269): Showdown draws both teams, and the log has no Team
// Preview. The player's party stands whole in the first request. The foe's Pokémon show one at a
// time, so its party starts with those the log has shown, in the order they showed, and holds a
// placeholder for each one still hidden, as many as the log's `|teamsize|` counts. A foe that shows
// later takes the first placeholder, which the page writes over before the command that sends the
// foe in (src/gen5/foe-join.ts). So a party slot is the place in the order of appearance, and no
// slot moves once a foe has it: the blocks that the game played stay as they are. A disguise of the
// foe's Zoroark is a member of its team, so it takes a slot of its own, and the Zoroark takes the
// next as it shows. Pure.
import type { Protocol } from '@pkmn/protocol'

import type { Member } from '../../live/truth.ts'
import type { BattleScript } from '../../script/events.ts'
import type { TeamMember } from '../../script/types.ts'
import type { FoeJoin } from '../foe-join.ts'
import { inLineOrder } from './fallbacks.ts'
import { expOf, type LiveNumbers, nearParty, PLACEHOLDER, sizeOf } from './live-party.ts'
import { checkLiveGen, type LiveStart, startOf } from './live-replay.ts'
import type { Gen5Replay } from './replay.ts'
import { revealedSets } from './revealed.ts'
import { sentIn } from './slots.ts'
import { partyMon, type Teams } from './teams.ts'

/** A member of the player's request as the log's team would show it. */
const teamMember = ({ ident, mon }: Member): TeamMember => ({
  species: mon.speciesForme,
  name: ident,
  level: mon.level,
  shiny: mon.shiny,
  ...(mon.gender === 'M' || mon.gender === 'F' ? { gender: mon.gender } : {}),
})

/** `script` with the player's whole team: behind the members that the log has sent in stand the
 * others of `members`, in the request's order. The log counts its team by what came in, so each
 * later build's script goes through here again. A script with Team Preview has the whole team and
 * stays as it is. */
export function wholeNear(script: BattleScript, members: readonly Member[]): BattleScript {
  if (script.preview !== undefined) return script
  const { near } = script.teams
  const came = new Set(near.map(({ name }) => name))
  const rest = members.filter(({ ident }) => !came.has(ident)).map(teamMember)
  return { ...script, teams: { ...script.teams, near: [...near, ...rest] } }
}

/** The foe `member` that the log's team lists at `index`, as the log shows it by now: its party
 * member with the experience of its level, the line that sent it in, and its fallbacks. */
function shownFoe(
  script: BattleScript,
  member: TeamMember,
  index: number,
  { font, growth }: LiveNumbers,
) {
  const set = revealedSets(script).sets.far[index] ?? { moves: [] }
  const sent = script.events.find((event) => sentIn(event, 'far') === index)
  const line = sent?.line ?? sizeOf(script, 'far').line
  const shown = { member, set, side: 'far', line } as const
  const { mon, fallbacks } = partyMon(shown, font.chars, script.gen, 'revealed')
  return { mon: { ...mon, exp: expOf(member.species, member.level, growth) }, line, fallbacks }
}

/** Throws by name when the log shows more foes than the party has slots. */
function checkRoom({ teams: { far } }: BattleScript, slots: number): void {
  if (far.length <= slots) return
  const count = `${String(far.length)} foes of a team of ${String(slots)}`
  throw new Error(`the log shows ${count}: ${far.map(({ species }) => species).join(', ')}`)
}

/** `start` with each foe that `script` shows and the start does not know yet in the place of the
 * first placeholder left, and the slots they took. The foes it knows stay as they are, whatever the
 * log has shown of them since. Throws by name on a foe past the team's size. A battle with Team
 * Preview knows every foe from the start. */
export function meetFoes(
  script: BattleScript,
  start: LiveStart,
  numbers: LiveNumbers,
): { start: LiveStart; slots: readonly number[] } {
  if (script.preview !== undefined) return { start, slots: [] }
  const { parties, lines, fallbacks } = start.teams
  checkRoom(script, parties.far.length)
  const known = parties.far.filter((mon) => mon !== PLACEHOLDER).length
  const fresh = script.teams.far
    .slice(known)
    .map((member, i) => shownFoe(script, member, known + i, numbers))
  if (fresh.length === 0) return { start, slots: [] }
  const teams: Teams = {
    parties: { ...parties, far: parties.far.map((mon, slot) => fresh[slot - known]?.mon ?? mon) },
    lines: { ...lines, far: lines.far.map((line, slot) => fresh[slot - known]?.line ?? line) },
    fallbacks: inLineOrder([...fallbacks, ...fresh.flatMap((one) => one.fallbacks)]),
  }
  return { start: { ...start, teams }, slots: fresh.map((_, i) => known + i) }
}

/** The start of a live battle of a random format, from its battle script with the whole near team
 * (`wholeNear`) and the player's first request for a move. Throws by name on another generation than
 * Gen 5, on a log that shows no foe or not the size of its team, and on a player's member Black 2
 * cannot follow (live-party.ts). */
export function randomStart(
  script: BattleScript,
  request: Protocol.MoveRequest,
  numbers: LiveNumbers,
  id: string,
): LiveStart {
  checkLiveGen(script)
  if (script.teams.far.length === 0) throw new Error('the log shows no far lead yet')
  const near = nearParty(script, request, numbers)
  const { size, line } = sizeOf(script, 'far')
  const slots = Array.from({ length: size }, (_, slot) => slot)
  const teams: Teams = {
    parties: { near: near.mons, far: slots.map(() => PLACEHOLDER) },
    lines: { near: near.lines, far: slots.map(() => line) },
    fallbacks: inLineOrder(near.fallbacks),
  }
  return meetFoes(script, startOf(script, request, { id, teams, far: slots }), numbers).start
}

/** The foes in `slots` as they join the battle that the game plays: each with the Pokémon that
 * `replay`, built on `start`, writes for its slot. */
export function foeJoins(
  { teams }: Pick<LiveStart, 'teams'>,
  { parties }: Pick<Gen5Replay, 'parties'>,
  slots: readonly number[],
): FoeJoin[] {
  return slots.map((slot) => {
    const species = teams.parties.far[slot]?.species
    const written = parties.opponent[slot]
    if (species === undefined || written === undefined) {
      throw new Error('the foe’s party holds no Pokémon in a slot that joins')
    }
    return { slot, species, written }
  })
}
