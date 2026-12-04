// The contents of pokebw2's form records (#158). A form with a personal record of its own keeps it
// in res/pokemon/<species>/form_<n>.json, and the place of a forme in @pkmn's formeOrder is its
// form (gen5-bw2-forms.ts). So the types, abilities and stats of the record at a forme's place must
// be the forme's own, and a reorder at a new pin or a new @pkmn stops the generator by the forme's
// name. The errors name the forme and the role, and show no number of pokebw2.
import type { Specie } from '@pkmn/data'

import { constantMatches, gen5 } from '../src/gen5/backend/names.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { parsed } from './gen5-bw2-json.ts'

/** What @pkmn's data is called in a message: one with "Gen 5" would be withheld (bw2Error). */
export const PKMN = "@pkmn's gen5 data"

/** A forme's data as its record holds them: the names of its types, the names of its abilities, the
 * hidden one last, and its base stats. */
export interface FormeData {
  readonly types: readonly string[]
  readonly abilities: readonly string[]
  readonly stats: Specie['baseStats']
}

/** The species whose abilities a forme's record holds: the one that a forme of a battle alone comes
 * from, as Darmanitan for its Zen Mode, and else the forme itself. */
function abilitiesFrom(forme: Specie): Specie {
  const [from = forme.name] = [forme.battleOnly ?? []].flat()
  return gen5.species.get(from) ?? forme
}

export const formeData = (forme: Specie): FormeData => ({
  types: forme.types,
  abilities: Object.values(abilitiesFrom(forme).abilities),
  stats: forme.baseStats,
})

/** The keys of a record that the check reads. */
interface FormRecord {
  types: string[]
  abilities: string[]
  hidden_ability: string
  base_stats: Record<string, number>
}

function recordOf(name: string, text: string): FormRecord {
  const record = parsed(text, `${name}'s record`) as Partial<FormRecord>
  const { types, abilities, hidden_ability, base_stats } = record
  if (!types || !abilities || !hidden_ability || !base_stats) {
    throw bw2Error(`${name}: its record lacks types, abilities, hidden_ability or base_stats`)
  }
  return { types, abilities, hidden_ability, base_stats }
}

/** Whether `constants`, each counted once, are the constants of `names` in their order. A record
 * fills a second type or a hidden ability that a Pokémon lacks with its first one. */
function sameNames(constants: readonly string[], names: readonly string[]): boolean {
  const held = [...new Set(constants)]
  return (
    held.length === names.length && names.every((name, i) => constantMatches(held[i] ?? '', name))
  )
}

/** pokebw2's key of a stat, such as `special_attack`: its full name in @pkmn's data. */
const statKey = (stat: keyof Specie['baseStats']) =>
  gen5.stats.display(stat, true).toLowerCase().replaceAll(' ', '_')

const sameStats = (held: FormRecord['base_stats'], stats: FormeData['stats']) =>
  [...gen5.stats].every((stat) => held[statKey(stat)] === stats[stat])

/** Throws by the forme's name when the record in `text` has other types, abilities or stats. */
export function checkFormRecord(name: string, data: FormeData, text: string): void {
  const record = recordOf(name, text)
  const abilities = [...record.abilities, record.hidden_ability].filter(
    (ability) => ability !== 'ABILITY_NONE',
  )
  const same: [string, boolean][] = [
    ['types', sameNames(record.types, data.types)],
    ['abilities', sameNames(abilities, data.abilities)],
    ['stats', sameStats(record.base_stats, data.stats)],
  ]
  const other = same.find(([, equal]) => !equal)
  if (other) throw bw2Error(`${name}: the record at its form has other ${other[0]} than ${PKMN}`)
}
