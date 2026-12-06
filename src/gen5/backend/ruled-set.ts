// The ruled set (#139, lane plan D3): the one rule for what the party writes of a member, from what
// the log reveals of it (revealed.ts), its species and the battle's generation. The moves the log
// reveals, at most four, and none past them; the revealed item if Gen 5 has it, else none; the
// revealed ability, else the species' first one in the battle's generation, which is none in Gen 1
// and 2 (D2), and none for Illusion (#159); nature Hardy. A live battle's foe holds no ability
// until the log shows one (#177). A forme takes its own first ability, not
// its base species': the party draws it in its own form (#140, D5). Black 2's server gives
// ABILITY_NONE no handler (AbilityEvent_AddItem in pokebw2's
// src/battle/handler/ability_handlers.c), so a Pokémon of no ability never acts by one. An item Gen
// 5 lacks is listed (D6), and so is a member the log reveals no move, item or ability of, with what
// the rule gave it (D4). Pure.
import type { Side } from '../../script/types.ts'
import type { Gen5Fallback } from './fallbacks.ts'
import { effectId, generation } from './names.ts'
import type { RevealedSet } from './revealed.ts'

/** The nature of every Pokémon: the log never shows one. */
export const NATURE = 'Hardy'

/** What the party writes of a member. No ability writes the format's ABILITY_NONE, no item its
 * ITEM_NONE. */
export interface RuledSet {
  readonly nature: string
  readonly ability?: string
  readonly item?: string
  readonly moves: readonly string[]
}

/** A member as the rule reads it: what the log reveals, its species, and its side and the line
 * where the log first shows it, where the list names what the rule gave it. */
export interface RuledMember {
  readonly set: RevealedSet
  readonly species: string
  readonly side: Side
  readonly line: number
}

/** The ability under which a Pokémon comes in, and can faint, as another of its side. */
export const ILLUSION = 'Illusion'

/** What a member the log shows no ability of holds: its species' first one, as in a replay, or
 * none, as for the foe in a live battle, whose ability is unknown until the log shows it (#177). */
export type AbilityRule = 'first' | 'revealed'

/** The ability the party writes: none for Illusion, else the revealed one, else what `rule` says.
 * The log names the Pokémon that shows, so the party holds that one for a disguise, and Zoroark
 * comes in under its own name. UpdatePartyIllusionDisguises would disguise it there (#159). */
export function ruledAbility(
  set: RevealedSet,
  species: string,
  gen: number,
  rule: AbilityRule = 'first',
): string | undefined {
  const ability = set.ability ?? (rule === 'first' ? firstAbility(species, gen) : undefined)
  return ability === ILLUSION ? undefined : ability
}

/** The first ability of `species`, a forme's own name, in generation `gen`, and none where that
 * generation knows no ability. */
function firstAbility(species: string, gen: number): string | undefined {
  const found = generation(gen).species.get(species)
  if (found === undefined) throw new Error(`no Gen ${String(gen)} species ${species}`)
  const first = found.abilities[0]
  return first === '' ? undefined : first
}

/** Whether the log reveals no move, item or ability of `set` (#139, D4). */
const unrevealed = (set: RevealedSet) =>
  set.moves.length === 0 && set.item === undefined && set.ability === undefined

/** The `set` fallback of a member the log reveals nothing of: what the rule gave it. */
function setFallback(member: RuledMember, ability: string | undefined, gen: number): Gen5Fallback {
  const { species, side, line } = member
  const given =
    ability === undefined
      ? 'no ability'
      : `${ability}, its species’ first ability in Gen ${String(gen)}`
  const detail =
    `the log shows no move, item or ability of the ${side} side’s ${species}: ` +
    `Black 2 holds it with no move, no item and ${given}`
  return { line, kind: 'set', detail }
}

/** The `item` fallback of a member whose revealed `item` Gen 5 lacks (D6). */
function itemFallback({ species, side, line }: RuledMember, item: string): Gen5Fallback {
  const detail = `the ${side} side’s ${species} holds ${item}, which Black 2 lacks: it holds no item`
  return { line, kind: 'item', detail }
}

/** The set the party writes of `member` in a battle of generation `gen`, and its fallbacks. */
export function ruledSet(
  member: RuledMember,
  gen: number,
  rule: AbilityRule = 'first',
): { set: RuledSet; fallbacks: Gen5Fallback[] } {
  const { set: revealed, species } = member
  const ability = ruledAbility(revealed, species, gen, rule)
  const { item } = revealed
  /** The revealed item, where Gen 5 lacks it. */
  const lacked = item !== undefined && effectId('item', item) === undefined ? item : undefined
  const set: RuledSet = {
    nature: NATURE,
    ...(ability === undefined ? {} : { ability }),
    ...(item === undefined || lacked !== undefined ? {} : { item }),
    moves: revealed.moves,
  }
  const fallbacks = [
    ...(unrevealed(revealed) ? [setFallback(member, ability, gen)] : []),
    ...(lacked === undefined ? [] : [itemFallback(member, lacked)]),
  ]
  return { set, fallbacks }
}
