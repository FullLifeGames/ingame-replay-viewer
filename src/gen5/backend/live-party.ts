// Both parties of a live battle, fixed at its first menu (#177). The player's own Pokémon come
// from Showdown's request, in its order: species and forme, nickname, gender, shininess, item,
// ability, the four moves with their PP Ups, and the IVs, EVs and nature that give the request's
// stats (live-spread.ts). The foe's come from Team Preview: the leads first, then the preview's
// order, matched by base species, each with what the log shows of it by then. A level below 100
// takes its experience from the species' growth rate, and a Zoroark of the player's keeps Illusion,
// by which the game disguises it itself (#199). The game also plays the Imposter of a Pokémon that
// leads, so one whose Imposter failed on Showdown gets no ability (#262). Pure.
import { type StatsTable, toID, type TypeName } from '@pkmn/data'
import type { Protocol } from '@pkmn/protocol'

import { monNameWords } from '../../script/details-team.ts'
import type { BattleScript } from '../../script/events.ts'
import { placeOf } from '../../script/places.ts'
import type { Side } from '../../script/types.ts'
import { type Gen5Fallback, inLineOrder } from './fallbacks.ts'
import { fitName } from './font.ts'
import { solveSpread } from './live-spread.ts'
import { baseSpecie, gen5, moveEntry } from './names.ts'
import { maxPp, type PartyMon } from './party-mon.ts'
import { revealedSets } from './revealed.ts'
import { ruledSet } from './ruled-set.ts'
import { partyMon, previewLine, type Shown, type Teams, unshown } from './teams.ts'
import { LiveRefusalError } from './live-refusal.ts'
import type { ReplayNumbers } from './replay.ts'
import type { GrowthNumbers } from '../bw2-numbers.ts'

/** The numbers a live battle's parties take: the font's characters and the growth tables. */
export interface LiveNumbers {
  font: ReplayNumbers['font']
  growth: GrowthNumbers
}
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

/** The experience that gives `species` its level: the entry of its base species' rate at that
 * level. The game computes a party Pokémon's level from it as the party list opens. Throws by name
 * on a species or a rate the growth numbers lack. */
export function expOf(species: string, level: number, { rates, exp }: GrowthNumbers): number {
  const base = baseSpecie(species).name
  const rate = rates[toID(base)]
  const found = rate === undefined ? undefined : exp[rate]?.[level]
  if (found === undefined)
    throw new Error(`the growth numbers give ${base} no experience at its level`)
  return found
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
function ownMon(
  mon: RequestMon,
  active: Protocol.Request.ActivePokemon | null | undefined,
  growth: GrowthNumbers,
) {
  const ability = gen5.abilities.get(mon.baseAbility)?.name ?? mon.baseAbility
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
    own: {
      ...spread,
      exp: expOf(species, mon.level, growth),
      ppUps: moves.map((name, i) => ppUpsOf(name, shown[i])),
    },
  }
  return own
}

/** The size of `side`'s team by the log's `|teamsize|`, and that line. */
export function sizeOf(script: BattleScript, side: Side): { size: number; line: number } {
  const found = script.events.find((event) => event.kind === 'teamSize' && event.side === side)
  if (found?.kind !== 'teamSize') throw new Error(`the log names no size of the ${side} team`)
  return found
}

/** The line where the log first shows the `side` member of `species`: its first switch-in, else
 * Team Preview, or in a battle without one the size of its team. */
function lineOf(script: BattleScript, side: Side, species: string): number {
  const base = baseSpecie(species).name
  const sent = script.events.find(
    (event) =>
      event.kind === 'switchIn' &&
      event.who.side === side &&
      baseSpecie(script.teams[side][event.who.index]?.species ?? species).name === base,
  )
  if (sent !== undefined) return sent.line
  if (script.preview === undefined) return sizeOf(script, side).line
  return previewLine(script, side, species)
}

/** Whether the player's Pokémon `mon` leads at `place` with an Imposter that the log shows no copy
 * of. Showdown refuses it against a disguised Zoroark, which the game's foe is not: its party holds
 * the Pokémon the log shows. */
const isRefusedImposter = (script: BattleScript, mon: RequestMon, place: number): boolean =>
  mon.baseAbility === toID('Imposter') &&
  !script.events.some(
    (event) =>
      event.kind === 'transform' && event.who.side === 'near' && placeOf(event.who) === place,
  )

/** The foe's Pokémon that a random format has not shown yet (#269, live-random.ts): the party holds
 * it so that the menu counts the whole team, and the page writes the real one over it before it
 * comes in. Any species of Gen 5 does, as it never shows. */
export const PLACEHOLDER: PartyMon = {
  species: 'Unown',
  name: 'Unown',
  nicknamed: false,
  level: 1,
  shiny: false,
  nature: 'Hardy',
  moves: [],
}

/** The player's party in the request's order, each name fitted to the font. */
export function nearParty(
  script: BattleScript,
  request: Protocol.MoveRequest,
  numbers: LiveNumbers,
) {
  const { chars } = numbers.font
  const fallbacks: Gen5Fallback[] = []
  const lines: number[] = []
  const mons = request.side.pokemon.map((mon, i) => {
    const own = ownMon(mon, request.active[i], numbers.growth)
    if (request.active[i] && isRefusedImposter(script, mon, i)) delete own.ability
    const line = lineOf(script, 'near', own.species)
    const fit = fitName(own.name, chars, { line, what: monNameWords(own.species) })
    fallbacks.push(...fit.fallbacks)
    lines.push(line)
    return { ...own, name: fit.text }
  })
  return { mons, lines, fallbacks }
}

/** The foe's leads, one in a single and two in a double, the left one first: the team index of each
 * place's first send-in, and its line. */
function farLeads(script: BattleScript): { index: number; line: number }[] {
  const leads = new Map<number, { index: number; line: number }>()
  for (const event of script.events) {
    if (event.kind !== 'switchIn' || event.who.side !== 'far') continue
    const place = placeOf(event.who)
    if (!leads.has(place)) leads.set(place, { index: event.who.index, line: event.line })
  }
  return [...leads].sort(([a], [b]) => a - b).map(([, lead]) => lead)
}

/** The foe's members in live order: the leads as they came in, then the rest in Team Preview's
 * order, as it shows them. A lead leaves the preview's list by its base species. */
function farShown(script: BattleScript): Shown[] {
  const preview = script.preview?.far
  if (preview === undefined) {
    throw new LiveRefusalError('a live battle with no Team Preview', { kind: 'preview' })
  }
  const rest = [...preview]
  const { far: sets } = revealedSets(script).sets
  const leads = farLeads(script).flatMap(({ index, line }): Shown[] => {
    const member = script.teams.far[index]
    if (member === undefined) return []
    const base = baseSpecie(member.species).name
    const at = rest.findIndex((one) => baseSpecie(one.species).name === base)
    if (at !== -1) rest.splice(at, 1)
    return [{ member, set: sets[index] ?? { moves: [] }, side: 'far', line }]
  })
  if (leads.length === 0) throw new Error('the log shows no far lead yet')
  return [
    ...leads,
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
  numbers: LiveNumbers,
): Teams {
  const chars = numbers.font.chars
  const shown = farShown(script)
  const near = nearParty(script, request, numbers)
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

/** The `set` rows of the foe's members that `script`, the whole log of a battle, reveals no move,
 * item or ability of (#241). The start gives every foe that has not moved by then such a row, so a
 * running battle lists them at its end alone. Of two of one species, each that showed something
 * takes one row away. A placeholder stands for no Pokémon the log names, so it has no row. */
export function unshownFoes(
  script: BattleScript,
  { parties, lines }: Pick<Teams, 'parties' | 'lines'>,
): Gen5Fallback[] {
  const { sets } = revealedSets(script)
  const shown = script.teams.far.flatMap((member, index) => {
    const { moves = [], item, ability } = sets.far[index] ?? {}
    const nothing = moves.length === 0 && item === undefined && ability === undefined
    return nothing ? [] : [baseSpecie(member.species).name]
  })
  return parties.far.flatMap((mon, i) => {
    if (mon === PLACEHOLDER) return []
    const at = shown.indexOf(baseSpecie(mon.species).name)
    if (at !== -1) {
      shown.splice(at, 1)
      return []
    }
    const member = { set: { moves: [] }, species: mon.species, line: lines.far[i] ?? 0 }
    return ruledSet(member, script.gen, 'revealed').fallbacks
  })
}
