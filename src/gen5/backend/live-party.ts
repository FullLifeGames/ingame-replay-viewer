// Both parties of a live battle, fixed at its first menu (#177). The player's own Pokémon come
// from Showdown's request, in its order: species and forme, nickname, gender, shininess, item,
// ability, the four moves with their PP Ups, and the IVs, EVs and nature that give the request's
// stats (live-spread.ts). The foe's come from Team Preview: the lead first, then the preview's
// order, matched by base species, each with what the log shows of it by then. Black 2 refuses a
// player's member below level 100 and one whose ability is Illusion, each by name (D4, D5). Pure.
import type { StatsTable, TypeName } from '@pkmn/data'
import type { Protocol } from '@pkmn/protocol'

import { monNameWords } from '../../script/details-team.ts'
import type { BattleScript } from '../../script/events.ts'
import type { Side } from '../../script/types.ts'
import { type Gen5Fallback, inLineOrder } from './fallbacks.ts'
import { fitName } from './font.ts'
import { solveSpread } from './live-spread.ts'
import { baseSpecie, gen5, moveEntry } from './names.ts'
import { maxPp, type PartyMon } from './party-mon.ts'
import { revealedSets } from './revealed.ts'
import { ILLUSION } from './ruled-set.ts'
import { firstSwitchIns, partyMon, previewLine, type Shown, type Teams, unshown } from './teams.ts'
import { LiveRefusalError } from './live-refusal.ts'

/** More experience than any species needs for level 100. The game computes a party Pokémon's
 * level from it as the party list opens. */
const FULL_EXP = 2_000_000

/** The one level whose experience the backend writes (D4). */
const LEVEL = 100
/** The most PP Ups a move takes; Showdown gives each move as many. */
const MOST_PP_UPS = 3

type RequestMon = Protocol.Request.Pokemon
type ActiveMove = Protocol.Request.ActivePokemon['moves'][number]

/** A move by a request's ID. Showdown adds the power to Return's and Frustration's IDs, and the
 * active list adds it to Hidden Power's. */
function moveOf(id: string) {
  const found = gen5.moves.get(id) ?? gen5.moves.get(id.replace(/\d+$/, ''))
  if (found === undefined) {
    throw new LiveRefusalError(`no Gen 5 move of the request’s ${id}`, { kind: 'move', id })
  }
  return found
}

/** The PP Ups that give the active list's `maxpp`: the fewest that do, else as many as a move
 * takes (D9). A move off the field shows no `maxpp`. */
function ppUpsOf(name: string, shown: ActiveMove | undefined): number {
  const maxpp = shown !== undefined && 'maxpp' in shown ? shown.maxpp : undefined
  if (maxpp === undefined || moveOf(shown?.id ?? '').name !== name) return MOST_PP_UPS
  const fits = [0, 1, 2, MOST_PP_UPS].find((ups) => maxPp(name, ups) === maxpp)
  return fits ?? MOST_PP_UPS
}

/** Hidden Power's type from the side list, and its power from the active list's name. */
function hiddenPowerOf(moves: readonly string[], shown: readonly ActiveMove[]) {
  const hiddenPower = moveEntry('Hidden Power').num
  const at = moves.findIndex((id) => moveOf(id).num === hiddenPower)
  if (at === -1) return undefined
  const type: TypeName = moveOf(moves[at] ?? '').type
  const power = /\d+$/.exec(shown[at]?.id ?? '')?.[0]
  return power === undefined ? { type } : { type, power: Number(power) }
}

/** Throws by name on a member Black 2 cannot play live. */
function checkOwn(mon: RequestMon, ability: string) {
  if (mon.level < LEVEL) {
    const refusal = { kind: 'level', name: mon.name, level: mon.level } as const
    const level = String(mon.level)
    throw new LiveRefusalError(
      `a near member below level 100: ${mon.name} at level ${level}`,
      refusal,
    )
  }
  if (ability === ILLUSION) {
    const refusal = { kind: 'illusion', name: mon.name } as const
    throw new LiveRefusalError(`a near member with ${ILLUSION}: ${mon.name}`, refusal)
  }
}

/** The item and the gender of `mon` as a party member takes them: none for no item, and none
 * for a genderless Pokémon. */
function itemAndGender({ item, gender }: RequestMon): Pick<PartyMon, 'item' | 'gender'> {
  const name = item === '' ? undefined : (gen5.items.get(item)?.name ?? item)
  return {
    ...(name === undefined ? {} : { item: name }),
    ...(gender === 'M' || gender === 'F' ? { gender } : {}),
  }
}

/** The player's member `mon`, with its moves in place when it is `active`. */
function ownMon(mon: RequestMon, active: Protocol.Request.ActivePokemon | null | undefined) {
  const ability = gen5.abilities.get(mon.baseAbility)?.name ?? mon.baseAbility
  checkOwn(mon, ability)
  const species = mon.speciesForme
  const moves = mon.moves.map((id) => moveOf(id).name)
  const shown = active?.moves ?? []
  const stats: StatsTable = { hp: mon.maxhp, ...mon.stats }
  const hiddenPower = hiddenPowerOf(mon.moves, shown)
  const want = { species, level: mon.level, stats, who: `your ${mon.name}` }
  const spread = solveSpread(hiddenPower ? { ...want, hiddenPower } : want)
  const own: PartyMon = {
    species,
    name: mon.name,
    nicknamed: mon.name !== baseSpecie(species).name,
    level: mon.level,
    ...itemAndGender(mon),
    shiny: mon.shiny,
    nature: spread.nature,
    ability,
    moves,
    own: { ...spread, exp: FULL_EXP, ppUps: moves.map((name, i) => ppUpsOf(name, shown[i])) },
  }
  return own
}

/** The line where the log first shows the `side` member of `species`: its first switch-in, else
 * Team Preview. */
function lineOf(script: BattleScript, side: Side, species: string): number {
  const base = baseSpecie(species).name
  const sent = script.events.find(
    (event) =>
      event.kind === 'switchIn' &&
      event.who.side === side &&
      baseSpecie(script.teams[side][event.who.index]?.species ?? species).name === base,
  )
  return sent?.line ?? previewLine(script, side, species)
}

/** The player's party in the request's order, each name fitted to the font. */
function nearParty(script: BattleScript, request: Protocol.MoveRequest, chars: string) {
  const fallbacks: Gen5Fallback[] = []
  const lines: number[] = []
  const mons = request.side.pokemon.map((mon, i) => {
    const own = ownMon(mon, request.active[i])
    const line = lineOf(script, 'near', own.species)
    const fit = fitName(own.name, chars, { line, what: monNameWords(own.species) })
    fallbacks.push(...fit.fallbacks)
    lines.push(line)
    return { ...own, name: fit.text }
  })
  return { mons, lines, fallbacks }
}

/** The foe's members in live order: the lead as it came in, then the rest in Team Preview's
 * order, as it shows them. The lead leaves the preview's list by its base species. */
function farShown(script: BattleScript): Shown[] {
  const preview = script.preview?.far
  if (preview === undefined) {
    throw new LiveRefusalError('a live battle with no Team Preview', { kind: 'preview' })
  }
  const [lead] = [...firstSwitchIns(script, 'far')].sort(([, a], [, b]) => a - b)
  const member = lead && script.teams.far[lead[0]]
  if (lead === undefined || member === undefined) throw new Error('the log shows no far lead yet')
  const set = revealedSets(script).sets.far[lead[0]] ?? { moves: [] }
  const base = baseSpecie(member.species).name
  const at = preview.findIndex((one) => baseSpecie(one.species).name === base)
  const rest = preview.filter((_, i) => i !== at)
  return [
    { member, set, side: 'far', line: lead[1] },
    ...rest.map((one) => unshown(script, 'far', { member: one, set: { moves: [] } })),
  ]
}

/** Both parties of a live battle at its first menu: the near one from `request`, the far one from
 * Team Preview, with the lines that first show each member and the fallbacks of their names and
 * sets. Throws by name on a near member Black 2 cannot play live and on a battle with no Team
 * Preview. */
export function liveTeams(
  script: BattleScript,
  request: Protocol.MoveRequest,
  chars: string,
): Teams {
  const shown = farShown(script)
  const near = nearParty(script, request, chars)
  const fallbacks: Gen5Fallback[] = [...near.fallbacks]
  const far = shown.map((one) => {
    const made = partyMon(one, chars, script.gen, 'revealed')
    fallbacks.push(...made.fallbacks)
    return made.mon
  })
  return {
    parties: { near: near.mons, far },
    lines: { near: near.lines, far: shown.map(({ line }) => line) },
    fallbacks: inLineOrder(fallbacks),
  }
}
