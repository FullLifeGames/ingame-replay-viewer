// The maps from Showdown's names to Black 2's numbers (#106). In Gen 5 the game
// numbers its species, moves, items and abilities as @pkmn's dex does, so a name maps through
// @pkmn's Gen 5 data; scripts/gen5-names-real.test.ts holds each number to pokebw2's constant of
// the same name under CI. Natures and types go by name (@pkmn numbers the natures in another
// order than the game and the types not at all), from the generated lists, and a forme's form from
// the generated table. Pure: no number of the game is held here.
import {
  type Generation,
  Generations,
  type ID,
  type Move,
  type Nature,
  type Specie,
  type TypeName,
} from '@pkmn/data'
import { Dex } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events.ts'
import type { Effect, TeamMember } from '../../script/types.ts'
import type { FormNumbers, PkmNumbers } from '../bw2-numbers.ts'
import type { PkmGender } from '../pkm-fields.ts'

type GenerationsDex = ConstructorParameters<typeof Generations>[0]
/** @pkmn's data of every generation, the one instance the backend reads. */
const GENERATIONS = new Generations(Dex as GenerationsDex)

/** @pkmn's data of the battle's generation `num`, such as a species' abilities in Gen 3. */
export const generation = (num: number): Generation => GENERATIONS.get(num)

/** @pkmn's Gen 5 data, the numbers and entries of the game. */
export const gen5: Generation = generation(5)

/** The kinds of entry a name can be. */
export type NameKind = 'species' | 'move' | 'item' | 'ability'

/** Showdown's name and the name pokebw2's constant carries, for each one renamed since Gen 5.
 * The one list of names typed by hand; the typed Hidden Powers follow a rule (`gameName`). */
export const ACCEPTED_RENAMES: Readonly<Record<'move' | 'item', readonly [string, string][]>> = {
  move: [
    ['Smelling Salts', 'Smelling Salt'],
    ['Feint Attack', 'Faint Attack'],
    ['High Jump Kick', 'Hi Jump Kick'],
    ['Vise Grip', 'Vice Grip'],
  ],
  item: [
    ['Mail', 'Greet Mail'],
    ['Pretty Feather', 'Pretty Wing'],
  ],
}

function need<T>(found: T | undefined, kind: NameKind | 'nature', name: string): T {
  if (found === undefined) throw new Error(`no Gen 5 ${kind} ${name}`)
  return found
}

/** @pkmn's entry of a species as the name gives it, a forme's own, such as Landorus-Therian's
 * stats. */
export const gen5Specie = (name: string): Specie => need(gen5.species.get(name), 'species', name)

/** @pkmn's entry of a species' base form, such as Landorus for "Landorus-Therian". */
export function baseSpecie(name: string): Specie {
  const { baseSpecies } = gen5Specie(name)
  return need(gen5.species.get(baseSpecies), 'species', baseSpecies)
}

/** A species' base number, with the forme a name such as "Landorus-Therian" carries. */
export function gen5Species(name: string): { num: number; forme?: string } {
  const { forme } = gen5Specie(name)
  const { num } = baseSpecie(name)
  return forme ? { num, forme } : { num }
}

/** A Pokémon's form in Black 2 (#140): 0 for a species' base form, else the form that the table
 * of build/gen5/bw2.json gives the forme by @pkmn's name. Throws by name on a forme the table
 * lacks. */
export function gen5Form(forms: FormNumbers, name: string): number {
  const specie = gen5Specie(name)
  if (!specie.forme) return 0
  const found = forms[specie.name]
  if (found === undefined) throw new Error(`bw2.json has no form of ${specie.name}`)
  return found
}

/** @pkmn's entry of a move, for its PP. */
export const moveEntry = (name: string): Move => need(gen5.moves.get(name), 'move', name)

/** A move's number; every typed Hidden Power shares the one move's. */
export const gen5Move = (name: string): number => moveEntry(name).num

export const gen5Item = (name: string): number => need(gen5.items.get(name), 'item', name).num

export const gen5Ability = (name: string): number =>
  need(gen5.abilities.get(name), 'ability', name).num

/** The kinds of entry an effect of the log names. */
export type EffectKind = NonNullable<Effect['kind']>

const EFFECT_TABLES = { item: gen5.items, ability: gen5.abilities, move: gen5.moves }

/** @pkmn's Gen 5 ID of the `kind` named `name`, such as `leftovers` for the item "Leftovers": the
 * one way the backend tells an effect, whatever spelling the log uses. No name, or a name @pkmn
 * lacks, gives undefined. */
export const effectId = (kind: EffectKind, name: string | undefined): ID | undefined =>
  name === undefined ? undefined : EFFECT_TABLES[kind].get(name)?.id

/** The ID of a cause of the kind `kind`, and undefined for no cause or one of another kind. */
export const causeId = (kind: EffectKind, cause: Effect | undefined): ID | undefined =>
  cause?.kind === kind ? effectId(kind, cause.name) : undefined

/** The ID of a cause with no kind, such as `recoil` for `[from] Recoil`: @pkmn's Gen 5 condition
 * of that name, and undefined for a cause with a kind or a name @pkmn lacks. */
export const conditionCauseId = (cause: Effect | undefined): ID | undefined =>
  cause === undefined || cause.kind !== undefined ? undefined : gen5.conditions.get(cause.name)?.id

/** Whether `move` is the next turn of a locked move or the release of a two-turn move
 * (`lockedmove`): the client sets the move as the turn's fight action (AutoSelectAction). */
export const isLockedTurn = (move: Extract<ScriptEvent, { kind: 'move' }>): boolean =>
  conditionCauseId(move.calledBy) === 'lockedmove'

/** Whether `move` is the release of a two-turn move a turn after its charge turn: the moves with
 * @pkmn's `charge` flag carry `lockedmove` there alone. */
export const isChargeRelease = (move: Extract<ScriptEvent, { kind: 'move' }>): boolean =>
  isLockedTurn(move) && gen5.moves.get(move.move)?.flags.charge === 1

/** Whether another effect called the move: its `[from]` names something else than the move
 * itself (Pursuit on a switch, which HandlerPursuitStart only moves ahead of the switch) and than
 * the turn that a move locked (`isLockedTurn`). ServerControl_Fight runs both as any move, with the
 * move's own line. The one rule of a called move, for the moves the writer plays and the moves the
 * log reveals. */
export function isCalledMove(move: Extract<ScriptEvent, { kind: 'move' }>): boolean {
  const by = move.calledBy
  if (by === undefined) return false
  if (by.kind === undefined && effectId('move', by.name) === effectId('move', move.move)) {
    return false
  }
  return !isLockedTurn(move)
}

/** The caller whose call plays (#162, J2): HandlerSleepTalk sets no message of its own, so
 * ServerControl_Fight's delegate branch puts the called move's line through
 * ServerDisplay_MoveMessage and runs ServerControl_ExecuteMove as for any move. */
const PLAYED_CALLER = 'sleeptalk'

/** The caller whose call Showdown's client counts among the known moves (@pkmn/client's useMove):
 * Sleep Talk's alone, and no other caller's. A rule of its own, not `PLAYED_CALLER`'s (#195). */
const REMEMBERED_CALLER = 'sleeptalk'

/** Whether `move` is a call that the client remembers as the Pokémon's own move. */
export const isRememberedCall = (move: Extract<ScriptEvent, { kind: 'move' }>): boolean =>
  causeId('move', move.calledBy) === REMEMBERED_CALLER

/** Whether `move` waits whole as a called move (`isCalledMove`): every caller's call but Sleep
 * Talk's, which plays as the move's first use. The other callers wait as #162's rests name them. */
export const isHeldCall = (move: Extract<ScriptEvent, { kind: 'move' }>): boolean =>
  isCalledMove(move) && causeId('move', move.calledBy) !== PLAYED_CALLER

/** The one normalising rule: accents dropped, letters and digits alone, upper case. */
const squashed = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()

/** Whether a constant such as SPECIES_NIDORAN_F names what Showdown calls "Nidoran-F": the same
 * letters and digits after the constant's prefix. */
export function constantMatches(constant: string, name: string): boolean {
  const rest = /^[A-Z]+?_(.+)$/.exec(constant)?.[1]
  return rest !== undefined && squashed(rest) === squashed(name)
}

const HIDDEN_POWER = need(gen5.moves.get('hiddenpower'), 'move', 'Hidden Power')

/** The name pokebw2's constant carries for a Showdown name: an accepted rename's Gen 5 name, the
 * one Hidden Power for a typed one, and the name itself otherwise. */
export function gameName(kind: NameKind, name: string): string {
  if (kind === 'move' && gen5Move(name) === HIDDEN_POWER.num) return HIDDEN_POWER.name
  const renames = kind === 'move' || kind === 'item' ? ACCEPTED_RENAMES[kind] : []
  return renames.find(([showdown]) => showdown === name)?.[1] ?? name
}

/** @pkmn's entry of a nature, for the stats it raises and lowers. */
export const natureEntry = (name: string): Nature => need(gen5.natures.get(name), 'nature', name)

/** The number of a generated list, `what`, under `constant`; throws by name on none. */
function listed(list: Readonly<Record<string, number>>, constant: string, what: string): number {
  const found = list[constant]
  if (found === undefined) throw new Error(`the list of ${what} has no ${constant}`)
  return found
}

/** A nature's number in the generated list, by its constant NATURE_<name>. */
export const gen5Nature = (natures: PkmNumbers['natures'], name: string): number =>
  listed(natures, `NATURE_${squashed(natureEntry(name).name)}`, 'natures')

/** A type's number in the generated list, by its constant TYPE_<name>: @pkmn numbers no type. */
export const gen5Type = (types: PkmNumbers['types'], name: TypeName): number =>
  listed(types, `TYPE_${squashed(name)}`, 'types')

/** The party format's gender for the battle script's; a member with none is genderless. */
export function pkmGender(gender: TeamMember['gender']): PkmGender {
  if (gender === 'M') return 'male'
  return gender === 'F' ? 'female' : 'none'
}

type Entry = Readonly<{ num: number; name: string }>

const byNumber = (all: Iterable<Entry>) => {
  const found = new Map<number, string>()
  for (const one of all) if (!found.has(one.num)) found.set(one.num, one.name)
  return found
}

const ENTRIES: Readonly<Record<NameKind, () => Iterable<Entry>>> = {
  species: () => [...gen5.species].filter((one) => !one.forme),
  move: () => gen5.moves,
  item: () => gen5.items,
  ability: () => gen5.abilities,
}

const names = new Map<NameKind, Map<number, string>>()

/** The Showdown name of a number of the game, such as a species read from the battle's RAM: a
 * species in its base form, a number @pkmn's Gen 5 lacks as nothing. */
export function nameOfNumber(kind: NameKind, num: number): string | undefined {
  let found = names.get(kind)
  if (found === undefined) {
    found = byNumber(ENTRIES[kind]())
    names.set(kind, found)
  }
  return found.get(num)
}
