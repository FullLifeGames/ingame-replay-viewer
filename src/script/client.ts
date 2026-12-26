import { Battle, Side } from '@pkmn/client'
import type { Pokemon } from '@pkmn/client'
import { Generations } from '@pkmn/data'
import { Dex } from '@pkmn/dex'

// @pkmn/dex declares optional fields that exactOptionalPropertyTypes reads as not matching
// @pkmn/data's Dex. The runtime objects match; the cast stays in this one place.
type GenerationsDex = ConstructorParameters<typeof Generations>[0]

type Details = Parameters<Side['addPokemon']>[0]

/** Details as a switch line writes them, by the client's brand. */
type Written = NonNullable<Parameters<Pokemon['checkDetails']>[0]>

/** Every entry a client's team has held, also one that another entry has replaced since. */
const indices = new WeakMap<Pokemon, number>()

/** The team index of a Pokémon the client tracks, which lasts for the whole battle. */
export function teamIndexOf(pokemon: Pokemon): number {
  const index = indices.get(pokemon)
  if (index === undefined) throw new Error('a Pokémon outside the teams has no team index')
  return index
}

/** The Pokémon that fainted last in each place of a side, by place; absent where none fainted. */
const faintedIn = new WeakMap<Side, (Pokemon | undefined)[]>()

/** The Pokémon that fainted last in each place of `side`, by place (#199). */
export const faintedPlacesOf = (side: Side): readonly (Pokemon | undefined)[] =>
  faintedIn.get(side) ?? []

/** The species each entry first showed, which a later `|detailschange|` does not overwrite. */
const shown = new WeakMap<Pokemon, string>()

/**
 * The species a team member first showed: its first switch line's, or Team Preview's if it never
 * came in. The client's `baseSpeciesForme` takes the forme of a later `|detailschange|`, such as a
 * Mega's or Palafin-Hero's; the game's party table holds the first species, and an op such as
 * MEGA_EVOLVE plays the change.
 */
export function shownSpeciesOf(pokemon: Pokemon): string {
  const species = shown.get(pokemon)
  if (species === undefined) throw new Error('a Pokémon outside the teams has shown no species')
  return species
}

/**
 * Name and details of an entry without the Tera Type, which a disguise can carry too, and without
 * the place: @pkmn/client writes one into the entry of a Morpeko that Terastallizes, with the forme
 * it then keeps (`p1a: ` for `p1: `), and would not find the entry when it comes back (#258).
 */
const identityOf = ({ searchid }: Pick<Details, 'searchid'>): string =>
  searchid.replace(/, tera:\w+/, '').replace(/^(p\d)[a-z]:/, '$1:')

/** The level as details write it (`, L80`); they leave level 100 out. */
const LEVEL = /, L\d+/

/** `details` with the level that `other` has, in the place where details write it. */
const atLevelOf = (details: string, other: string): Written =>
  details
    .replace(LEVEL, '')
    .replace(/^[^,]*/, (species) => `${species}${LEVEL.exec(other)?.[0] ?? ''}`) as Written

/**
 * A Pokémon that takes its own entry of Team Preview while another entry that has appeared shows
 * the same name and details. The build refuses the log by its line (AlikeRefusal).
 */
export class AlikeInTeam extends Error {
  override name = 'AlikeInTeam'
}

/**
 * A side whose team members keep their index. The client makes a new entry for a Pokémon that comes
 * in when its own entry fainted or stands in place, as a disguise's does, or left last in a double.
 * It then drops one of the two, and every member after that one moves up. Here the new entry takes
 * the old one's place.
 */
class SteadySide extends Side {
  override faint(pokemon: Pokemon, slot = pokemon.slot): void {
    const places = faintedIn.get(this) ?? []
    places[slot] = pokemon
    faintedIn.set(this, places)
    super.faint(pokemon, slot)
  }

  override addPokemon(details: Details, replaceSlot = -1): Pokemon {
    const index = replaceSlot >= 0 ? replaceSlot : this.entryOf(details)
    const size = this.team.length + (index >= 0 ? 0 : 1)
    const replaced = this.team[index]
    if (replaced !== undefined && !replaced.searchid) this.refuseAlike(details, replaced)
    const pokemon = super.addPokemon(details, index)
    if (this.team.length !== size) throw new Error('the client dropped another team member')
    indices.set(pokemon, this.team.indexOf(pokemon))
    // An entry a switch line named has shown its species; Team Preview's may hide a forme.
    shown.set(pokemon, replaced?.searchid ? shownSpeciesOf(replaced) : details.speciesForme)
    return pokemon
  }

  /**
   * Refuses a Pokémon that takes `entry` of Team Preview while another entry that has appeared
   * shows it by the same name and details: two alike, which no later line tells apart. It plays as
   * its own team member (#199) where the log allows: Team Preview shows the whole team, no member
   * can have Illusion in the log's generation to show a Pokémon a second time, and the client does
   * not drop one of two alike under the Species Clause. A living alike one on the bench is
   * found first as the entry, so this check only ever meets one that fainted or stands in place.
   */
  private refuseAlike(details: Details, entry: Pokemon): void {
    const alike = this.team.filter(
      (member) =>
        member !== entry && Boolean(member.searchid) && identityOf(member) === identityOf(details),
    )
    if (!details.searchid || alike.length === 0) return
    const shown = this.team.length >= this.totalPokemon
    if (!shown || this.battle.speciesClause || this.mayPose()) throw new AlikeInTeam()
  }

  /**
   * The entry a disguise shows at a level of its own, or undefined. Illusion copies the name and
   * the details of another member but keeps its own level, as a custom game with mixed levels
   * shows. A full team has no room for a new entry: where a member can have Illusion and no unseen
   * entry of Team Preview fits the details, the Pokémon is the one that showed this name and species
   * before, else the one of Team Preview with this species.
   */
  private posedEntry(details: Details): Pokemon | undefined {
    if (this.team.length < this.totalPokemon || !this.mayPose()) return undefined
    const text = (details as { details?: string }).details?.replace(/, tera:\w+/, '') ?? ''
    const unseen = this.team.filter((member) => !member.searchid)
    if (unseen.some((member) => member.checkDetails(text as Written))) return undefined
    const unlevelled = (one: Pick<Details, 'searchid'>) => identityOf(one).replace(LEVEL, '')
    const shown = this.team.find(
      (member) => member.searchid && unlevelled(member) === unlevelled(details),
    )
    return shown ?? unseen.find((member) => member.checkDetails(atLevelOf(text, member.details)))
  }

  /** Whether a member of the team can have Illusion in the log's generation. */
  private mayPose(): boolean {
    const { species } = this.battle.gen
    return this.team.some((member) =>
      Object.values(species.get(member.speciesForme)?.abilities ?? {}).includes('Illusion'),
    )
  }

  /**
   * The index of the entry that already shows the Pokémon, or -1. From Gen 5 on, a disguise can show
   * a fainted or standing one again, so a Pokémon alike is the same team member. The cost: two alike
   * share an index there when Team Preview is off. Before Gen 5 and without the Species Clause, it is
   * a second one while the team has room.
   */
  private entryOf(details: Details): number {
    // Team Preview names no Pokémon yet.
    if (!details.searchid) return -1
    const alike = this.team.filter((member) => identityOf(member) === identityOf(details))
    const benched = alike.find((member) => !member.fainted && !this.active.includes(member))
    const { gen, speciesClause } = this.battle
    const single = gen.num >= 5 || speciesClause || this.team.length >= this.totalPokemon
    const entry = benched ?? (single ? alike[0] : undefined) ?? this.posedEntry(details)
    return entry === undefined ? -1 : this.team.indexOf(entry)
  }
}

/**
 * A fresh @pkmn/client battle over the full dex; `|gen|` switches it to the log's generation. Each
 * generation holds what the dex knows, also a species its games lack, since formats such as National
 * Dex play them.
 */
export function newBattle(): Battle {
  return new Battle(
    // @pkmn/client 0.7.4 pins @pkmn/data ^0.10 and types its Battle against that copy; our
    // 0.11 Generations has the same shape (plan D2).
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- see above
    new Generations(Dex as GenerationsDex, ({ exists }) => exists === true),
    null,
    undefined,
    undefined,
    (battle, n, sets) => new SteadySide(battle, n, sets),
  )
}
