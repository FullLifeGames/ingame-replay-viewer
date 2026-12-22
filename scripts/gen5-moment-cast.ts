// The cast check of the hand scenes (#162): each move a Pokémon uses and each ability the log gives
// it must be one it can have in Gen 5, by @pkmn's data, so a scene shows no Pokémon the game could
// not hold. A hand scene names each Pokémon by its species.
import { gen5 } from '../src/gen5/backend/names.ts'

/** The Pokémon of a log line's first field, as `p2a: Gastrodon` names it. */
const holderOf = (field: string | undefined) => field?.replace(/^p[12][a-z]?: /, '') ?? ''

/** The Pokémon whose ability a line shows: a status names it by `[of]`, every other line in its
 * first field. */
function abilityHolder(parts: readonly string[]): string {
  const of = parts.find((field) => field.startsWith('[of] '))?.slice('[of] '.length)
  return holderOf(parts[1] === '-status' ? (of ?? parts[2]) : parts[2])
}

/** The ability a line shows, if any. */
function abilityOf(parts: readonly string[]): string | undefined {
  if (parts[1] === '-ability') return parts[3]
  return parts
    .slice(3)
    .find((field) => field.includes('ability: '))
    ?.split('ability: ')[1]
}

/** Whether `species` can have `ability` in Gen 5. */
function hasAbility(species: string, ability: string): boolean {
  const abilities = gen5.species.get(species)?.abilities
  return abilities !== undefined && Object.values(abilities).includes(ability)
}

/** Each move and ability of `lines` that its Pokémon cannot have in Gen 5, as "Species Move". */
export async function uncast(lines: readonly string[]): Promise<string[]> {
  const found = await Promise.all(
    lines.map(async (line): Promise<string[]> => {
      const parts = line.split('|')
      if (parts[1] === 'move') {
        const species = holderOf(parts[2])
        const move = parts[3] ?? ''
        return (await gen5.learnsets.canLearn(species, move)) ? [] : [`${species} ${move}`]
      }
      const ability = abilityOf(parts)
      if (ability === undefined) return []
      const species = abilityHolder(parts)
      return hasAbility(species, ability) ? [] : [`${species} ${ability}`]
    }),
  )
  return found.flat()
}
