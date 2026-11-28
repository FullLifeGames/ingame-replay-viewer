// The ruled set (#139, lane plan D3): the one rule for what the party writes of a member, from
// what the log reveals of it (revealed.ts), its species and the battle's generation. The moves
// the log reveals, at most four, and none past them; the revealed item if Gen 5 has it, else none;
// the revealed ability, else the species' first one in the battle's generation, which is none in
// Gen 1 and 2 (D2); nature Hardy. Black 2's server gives ABILITY_NONE no handler
// (AbilityEvent_AddItem in pokebw2's src/battle/handler/ability_handlers.c), so a Pokémon of no
// ability never acts by one. An item Gen 5 lacks is listed (D6). Pure.
import type { Side } from '../../script/types.ts'
import type { Gen5Fallback } from './fallbacks.ts'
import { effectId, generation } from './names.ts'
import type { RevealedSet } from './revealed.ts'

/** The nature of every Pokémon: the log never shows one. */
const NATURE = 'Hardy'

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

/** The ability the party writes: the revealed one, else the species' first in generation `gen`,
 * and none where that generation knows no ability. */
export function ruledAbility(set: RevealedSet, species: string, gen: number): string | undefined {
  if (set.ability !== undefined) return set.ability
  const found = generation(gen).species.get(species)
  if (found === undefined) throw new Error(`no Gen ${String(gen)} species ${species}`)
  const first = found.abilities[0]
  return first === '' ? undefined : first
}

/** The set the party writes of `member` in a battle of generation `gen`, and its fallbacks. */
export function ruledSet(
  member: RuledMember,
  gen: number,
): { set: RuledSet; fallbacks: Gen5Fallback[] } {
  const { set: revealed, species, side, line } = member
  const ability = ruledAbility(revealed, species, gen)
  const { item } = revealed
  const lacked = item !== undefined && effectId('item', item) === undefined
  const set: RuledSet = {
    nature: NATURE,
    ...(ability === undefined ? {} : { ability }),
    ...(item === undefined || lacked ? {} : { item }),
    moves: revealed.moves,
  }
  if (!lacked) return { set, fallbacks: [] }
  const detail = `the ${side} side’s ${species} holds ${item}, which Black 2 lacks: it holds no item`
  return { set, fallbacks: [{ line, kind: 'item', detail }] }
}
