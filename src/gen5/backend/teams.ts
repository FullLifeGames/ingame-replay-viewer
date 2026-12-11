// A battle script's teams as the parties the park writes (#106): each side's members in party
// order, each with the set that one rule gives it from what the log reveals (ruled-set.ts, #139).
// A forme goes in by its name, and the party writes its form (#140); a name goes through the
// battle's font (D8). A lead whose written ability the log never shows and which acts
// as it comes in is listed with what the game shows (#109, lane plan D4), and a side whose team
// size exceeds the members the log shows is listed once (#139, D5). A side that brings fewer
// than Team Preview shows holds the members it sends in (#167). Pure: the font's
// characters and the switch-in abilities come in from build/gen5/bw2.json.
import { leadAbilityDetail, monNameWords, teamSizeDetail } from '../../script/details-team.ts'
import type { BattleScript } from '../../script/events.ts'
import type { PreviewMember, Side, TeamMember } from '../../script/types.ts'
import { type Gen5Fallback, inLineOrder } from './fallbacks.ts'
import { fitName } from './font.ts'
import { baseSpecie, constantMatches } from './names.ts'
import type { PartyMon } from './party-mon.ts'
import { type RevealedSet, revealedSets } from './revealed.ts'
import { type AbilityRule, ruledAbility, ruledSet } from './ruled-set.ts'
import { afterLeads } from './rules.ts'
import { bringsFewer, partyOrder, sentIn } from './slots.ts'

/** Each side's party by Showdown's names, the line where the log first shows each member, in
 * party order, and what the game shows in place of what it lacks. */
export interface Teams {
  parties: Record<Side, PartyMon[]>
  lines: Record<Side, number[]>
  fallbacks: Gen5Fallback[]
}

/** A member and where the log first shows it: its first switch-in, else Team Preview. Its name is
 * the one the game shows (`shownMembers`). */
export interface Shown {
  readonly member: TeamMember
  readonly set: RevealedSet
  readonly side: Side
  readonly line: number
}

/** One Pokémon of the party in a battle of generation `gen`, with its fallbacks: each character
 * the font lacks, and the ruled set's under `rule`. */
export function partyMon(
  { member, set, line }: Shown,
  chars: string,
  gen: number,
  rule: AbilityRule = 'first',
) {
  const { species, gender, level, shiny } = member
  const base = baseSpecie(species).name
  const ruled = ruledSet({ set, species, line }, gen, rule)
  const { name } = member
  const fit = fitName(name, chars, { line, what: monNameWords(species) })
  const mon: PartyMon = {
    species,
    name: fit.text,
    nicknamed: name !== base,
    level,
    ...(gender === undefined ? {} : { gender }),
    shiny,
    ...ruled.set,
  }
  return { mon, fallbacks: [...fit.fallbacks, ...ruled.fallbacks] }
}

/** The line of `|teampreview|`, where a member that never switches in shows. */
export function previewLine(script: BattleScript, side: Side, species: string): number {
  const found = script.dropped.find((line) => line.text.startsWith('|teampreview'))
  if (found === undefined) throw new Error(`no line of the log shows the ${side} side’s ${species}`)
  return found.line
}

/** A species' base form's name in Gen 5: the party's base for `shownMembers`. */
const gen5Base = (species: string): string => baseSpecie(species).name

/** Team Preview's members that no team member matches by `base`, in preview order. */
function previewOnly(script: BattleScript, side: Side, base: BaseName): PreviewMember[] {
  const left = script.teams[side].map((member) => base(member.species))
  return (script.preview?.[side] ?? []).filter((member) => {
    const at = left.indexOf(base(member.species))
    if (at !== -1) left.splice(at, 1)
    return at === -1
  })
}

/** The line where each member is first sent in (`sentIn`), by team index. */
export function firstSwitchIns(script: BattleScript, side: Side): Map<number, number> {
  const found = new Map<number, number>()
  for (const event of script.events) {
    const index = sentIn(event, side)
    if (index !== undefined && !found.has(index)) found.set(index, event.line)
  }
  return found
}

/** A member that never switches in, as Team Preview shows it: named by its base species' name,
 * `base` of its species, and not shiny. */
export function unshown(
  script: BattleScript,
  side: Side,
  { member, set }: { member: PreviewMember; set: RevealedSet },
  base: BaseName = gen5Base,
): Shown {
  const { species, gender, level } = member
  const line = previewLine(script, side, species)
  return {
    member: { species, name: base(species), ...(gender ? { gender } : {}), level, shiny: false },
    set,
    side,
    line,
  }
}

/** A species' base form's name. */
export type BaseName = (species: string) => string

/** Each member of `side` with where it first shows and the name the game shows, in party order:
 * a member sent in goes by the log's name; a member never sent in, and a Team Preview member no
 * team member shares its base species with, by its base species' name, `base` of its species,
 * as Team Preview shows it. A side that brings fewer than Team Preview shows holds the members
 * it sends in alone (#167, lane plan D8). The party's `base` is Gen 5's; the count of newer
 * content (#169) passes one that knows the species Gen 5 lacks. */
export function shownMembers(
  script: BattleScript,
  side: Side,
  sets: readonly RevealedSet[],
  base: BaseName = gen5Base,
): Shown[] {
  const firstIn = firstSwitchIns(script, side)
  const team = partyOrder(script)[side].map((index): Shown => {
    const member = script.teams[side][index]
    if (member === undefined) throw new Error(`no ${side} team member ${String(index)}`)
    const set = sets[index] ?? { moves: [] }
    const line = firstIn.get(index)
    if (line === undefined) return unshown(script, side, { member, set }, base)
    return { member, set, side, line }
  })
  if (bringsFewer(script, side)) return team
  const extra = previewOnly(script, side, base).map((member) =>
    unshown(script, side, { member, set: { moves: [] } }, base),
  )
  return [...team, ...extra]
}

/** The name the log gives the player on `side` in its first `player` event, if any. */
function playerName(script: BattleScript, side: Side): string | undefined {
  const player = script.events.find((event) => event.kind === 'player' && event.side === side)
  return player?.kind === 'player' ? player.name : undefined
}

/** A `team` fallback for each side whose `|teamsize|` exceeds the members its party holds: the
 * party holds the members the log shows alone, and no member of our invention (#139, D5). The
 * row names the team by its trainer's name in the log (#170). */
function teamFallbacks(script: BattleScript, parties: Record<Side, PartyMon[]>): Gen5Fallback[] {
  return script.events.flatMap((event): Gen5Fallback[] => {
    if (event.kind !== 'teamSize') return []
    const shown = parties[event.side].length
    if (event.size <= shown) return []
    const detail = teamSizeDetail(shown, event.size, playerName(script, event.side))
    return [{ line: event.line, kind: 'team', detail }]
  })
}

/** Each side's party from a battle script, with the fallbacks of the teams in line order. */
export function partyTeams(script: BattleScript, chars: string): Teams {
  const revealed = revealedSets(script)
  const fallbacks: Gen5Fallback[] = [...revealed.fallbacks]
  const shown = {
    near: shownMembers(script, 'near', revealed.sets.near),
    far: shownMembers(script, 'far', revealed.sets.far),
  }
  const side = (of: Side) =>
    shown[of].map((one) => {
      const made = partyMon(one, chars, script.gen)
      fallbacks.push(...made.fallbacks)
      return made.mon
    })
  const parties = { near: side('near'), far: side('far') }
  const lines = (of: Side) => shown[of].map(({ line }) => line)
  fallbacks.push(...teamFallbacks(script, parties))
  return {
    parties,
    lines: { near: lines('near'), far: lines('far') },
    fallbacks: inLineOrder(fallbacks),
  }
}

/** A `game` fallback for each lead whose ability the log never shows while the written one is
 * among `memberIn`, the abilities whose handlers run as their Pokémon comes in: the game runs it
 * before the first menu (BtlServerFlow_StartBattle). */
export function leadAbilityFallbacks(
  script: BattleScript,
  memberIn: readonly string[],
): Gen5Fallback[] {
  const { sets } = revealedSets(script)
  const after = afterLeads(script.events)
  return script.events.flatMap((event, i): Gen5Fallback[] => {
    if (event.kind !== 'switchIn' || after[i] === true) return []
    const set = sets[event.who.side][event.who.index] ?? { moves: [] }
    const species = script.teams[event.who.side][event.who.index]?.species ?? ''
    const ability = ruledAbility(set, species, script.gen)
    if (set.ability !== undefined || ability === undefined) return []
    if (!memberIn.some((one) => constantMatches(one, ability))) return []
    return [{ line: event.line, kind: 'game', detail: leadAbilityDetail(ability, species) }]
  })
}
