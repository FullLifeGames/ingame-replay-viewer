// The rule for a forme change for good (#171, #203): a `|detailschange|` other than a Mega's, which
// Showdown writes with no `[from]`. What makes the change comes from @pkmn/dex:
//
// - an ability: the one the new forme requires, or the one the battle-only forme it turns back from
//   requires (Eiscue in snow); Terapagos-Terastal's is Tera Shift, the first ability of the species
//   it changes from;
// - a scene of its own: a Primal Reversion (`isPrimal`), an Ultra Burst (the forme requires a Z
//   crystal), a Tera forme (the forme requires a Tera type, and the Pokémon terastallized in the
//   line before).
//
// Showdown writes `-primal` and `-burst` right after the details, which already say the change, so
// those two lines drop as state (`drops.ts`) and the scene plays at the details. A change no ability
// and no scene makes stays unsupported with its reason.
import type { Pokemon } from '@pkmn/client'
import { Dex } from '@pkmn/dex'

import { LASTING_FORME_DETAIL } from '../details'
import type { FormScene } from '../effect-events'
import type { ScriptEvent } from '../events'
import { pokemonOf, refOf } from '../refs'
import type { RuleInput } from './index'

/** The ability that turns Terapagos into its Terastal forme, with no Terastallization. */
const TERA_SHIFT = Dex.abilities.get('Tera Shift').name

type DetailsInput = RuleInput<'|detailschange|'>

/** The scene of the lasting change into `species` that `pokemon` makes, if it has one of its own. */
function sceneOf(species: string, pokemon: Pokemon): FormScene | undefined {
  const forme = Dex.species.get(species)
  if (forme.isPrimal) return 'primal'
  const crystal = forme.requiredItem === undefined ? undefined : Dex.items.get(forme.requiredItem)
  if (crystal?.zMoveFrom !== undefined) return 'ultraBurst'
  if (forme.requiredTeraType !== undefined && pokemon.terastallized !== undefined) return 'tera'
  return undefined
}

/**
 * The ability behind a lasting change into `species`: the one the forme requires, or the one of the
 * battle-only forme the Pokémon turns back from (Eiscue in snow), or Tera Shift for the forme that
 * Tera Shift makes (the species it changes from has it first). Showdown's line names none.
 */
function abilityOf(species: string): string | undefined {
  const forme = Dex.species.get(species)
  if (forme.requiredAbility) return forme.requiredAbility
  const leaves = (forme.otherFormes ?? []).map((name) => Dex.species.get(name))
  const turnsBack = leaves.find((other) => [other.battleOnly].flat().includes(forme.name))
  if (turnsBack?.requiredAbility) return turnsBack.requiredAbility
  if (forme.requiredTeraType === undefined) return undefined
  const from = Dex.species.get(forme.changesFrom ?? forme.baseSpecies).abilities[0]
  return from === TERA_SHIFT ? from : undefined
}

const speciesAfter = ({ line, args: [, ident], battle }: DetailsInput) =>
  pokemonOf(battle, ident, line).speciesForme

/** Why a change is unsupported: no ability and no scene makes it. */
export function lastingUnsupported(input: DetailsInput): string | undefined {
  const { line, args, battle } = input
  const species = speciesAfter(input)
  const scene = sceneOf(species, pokemonOf(battle, args[1], line))
  return scene === undefined && abilityOf(species) === undefined ? LASTING_FORME_DETAIL : undefined
}

/**
 * A forme change for good, other than a Mega's, which drops as state: Ash-Greninja,
 * Mimikyu-Busted, Eiscue-Noice, Palafin-Hero, Zygarde-Complete, Terapagos's formes, the Primals,
 * Ultra Necrozma and Ogerpon's Tera formes. The client holds the new forme after the line.
 */
export function lastingFormChange(input: DetailsInput): ScriptEvent[] {
  const { line, args, battle } = input
  const species = speciesAfter(input)
  const scene = sceneOf(species, pokemonOf(battle, args[1], line))
  const name = scene === undefined ? abilityOf(species) : undefined
  const cause = name === undefined ? {} : { cause: { name, kind: 'ability' } as const }
  return [
    {
      kind: 'formChange',
      line,
      who: refOf(battle, args[1], line),
      species,
      ...cause,
      lasting: true,
      ...(scene === undefined ? {} : { scene }),
    },
  ]
}
