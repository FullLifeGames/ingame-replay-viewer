// The words of the details about the teams (#170), beside the event words of details.ts: one
// table, split by the file ceiling. Black 2's backend calls them for a Pokémon's set, item, name
// and moves, a team's size, a lead's ability and an avatar. A row's log line already shows whose
// Pokémon or team it is, so a detail names a Pokémon by its species and no side. Every word of the
// table writes the straight apostrophe, as the list's kind words and counts do.
import type { Side } from './types'

/** How a detail names a trainer's name: the quoted name and the row's `|player|` line tell the
 * two trainers apart. */
export const TRAINER_NAME_WORDS = "the trainer's name"

/** How a detail names a Pokémon's name. */
export const monNameWords = (species: string): string => `${species}'s name`

/** The places that show a trainer's cut name (#204). The challenge and the far trainer's send-out,
 * withdrawal and recall name the far trainer; the one line that names the near trainer says a
 * Pokémon went back to them. The win line prints the name whole and is named nowhere. */
export const TRAINER_NAME_PLACES: Readonly<Record<Side, string>> = {
  far: 'in the challenge and when the trainer sends out, withdraws or takes back a Pokémon',
  near: 'when a Pokémon goes back to the trainer',
}

/** A name past the room the game keeps for it, which shows as `shown`; a space where the room
 * ends shows as nothing, so the detail leaves it out. `places` names where the cut name shows,
 * when a name shows in some places only. */
export const nameCutDetail = (what: string, name: string, shown: string, places?: string): string =>
  `${what} "${name}" shows as "${shown.trimEnd()}"${places === undefined ? '' : ` ${places}`}`

/** A character of a name or a printed line that the game's font lacks, which shows as
 * `replacement`. */
export const fontCharacterDetail = (
  what: string,
  text: string,
  char: string,
  replacement: string,
): string => `${what} "${text}" shows "${replacement}" for "${char}"`

/** The ability the game gives a Pokémon the log reveals nothing of: its first in the battle's
 * generation, or none where that generation knows no ability. */
export interface GivenAbility {
  readonly ability: string
  readonly gen: number
}

/** A Pokémon the log reveals no move, item or ability of, and what the game gives it. */
export function unrevealedSetDetail(species: string, given: GivenAbility | undefined): string {
  if (given === undefined) return `the game gives ${species} no moves, item or ability`
  const { ability, gen } = given
  return `the game gives ${species} ${ability}, its first ability in Gen ${String(gen)}, and no moves or item`
}

/** An item the log reveals and the game lacks, so the Pokémon holds none. */
export const heldItemDetail = (species: string, item: string): string =>
  `${species} holds ${item} in the log and no item in the game`

/** A team of `size` of which the log shows `shown`, the members the game's team holds, named by
 * its trainer's name in the log where there is one, quoted as the trainer-name row quotes it. */
export function teamSizeDetail(shown: number, size: number, trainer: string | undefined): string {
  const team = trainer === undefined ? 'the team' : `the team of "${trainer}"`
  const held = shown === 1 ? 'that one' : `those ${String(shown)}`
  return `${team} has ${String(size)} Pokémon and the log shows ${String(shown)}, so the game's team holds ${held}`
}

/** A lead's ability that the log leaves out and the game shows as the lead comes in. */
export const leadAbilityDetail = (ability: string, species: string): string =>
  `the game shows ${species}'s ${ability} as it comes in`

/** A move the log reveals after four others; the game holds the first four. */
export const extraMoveDetail = (species: string, move: string): string =>
  `the log shows ${move} after ${species}'s first four moves; the game holds those four`

/** An avatar that spells no trainer class of the game, which shows `standIn`, a class's words. */
export const avatarClassDetail = (standIn: string): string =>
  `the game shows ${/^[AEIOU]/.test(standIn) ? 'an' : 'a'} ${standIn}`
