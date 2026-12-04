// The battle background of a replay in Black 2 (#144, #161). The set is a list of backgrounds by
// name: a zone's background goes by pokebw2's file name of the zone (res/field/zones/), with the
// season behind it where the season is not spring, and a background that no zone names goes by
// words of ours. scripts/gen5-bw2-backgrounds.ts holds the source of each one and reads its
// numbers into build/gen5/bw2.json. A replay takes the background at the CRC-32 of its ID modulo
// the set's size, so the page and the run script give one replay the same background every time,
// with no state.
import { crc32 } from '../patch/crc32.ts'
import type { BackgroundNumbers } from './bw2-numbers.ts'

/** The set, in the order the rule counts: every background of the game's battles that plays whole
 * and looks like no other of the set (docs/gen5-backend.md names the ones left out). A change of the size or the order moves every replay's background. The names
 * stand here by hand: the @pkmn libraries hold no battle backgrounds, and the generator checks each
 * one against pokebw2. */
export const BACKGROUNDS = [
  'route_19',
  'castelia_city',
  'lostlorn_forest',
  'clay_tunnel',
  'giant_chasm',
  'undella_bay',
  'desert_resort',
  'pokemon_league_9',
  'castelia_city_gym',
  'mistralton_cave',
  'pokemon_league_5',
  'pokemon_league_6',
  'pokemon_league_7',
  'pokemon_league_8',
  'ns_castle_5',
  'dragonspiral_tower_9',
  'route_19_summer',
  'route_19_autumn',
  'route_19_winter',
  'aspertia_city_summer',
  'aspertia_city_autumn',
  'aspertia_city_winter',
  'tournament',
  'tournament_final',
  'competition',
  'ghetsis',
  'black_tower_1',
  'black_tower_2',
  'black_tower_3',
  'black_tower_4',
  'white_treehollow_1',
  'white_treehollow_2',
  'white_treehollow_3',
  'white_treehollow_4',
  'brush',
] as const

/** A background of the set, by name. */
export type BackgroundName = (typeof BACKGROUNDS)[number]

/** The hour a lit background takes its zone's light at: noon, ours (#144, plan D2). */
export const BACKGROUND_HOUR = 12

/** The background of the set that the replay of `id` plays on: the one at the CRC-32 of the ID's
 * UTF-8 modulo the set's size. */
export function backgroundOf(id: string): BackgroundName {
  const at = crc32(new TextEncoder().encode(id)) % BACKGROUNDS.length
  return BACKGROUNDS[at] as BackgroundName
}

/** The numbers of the background `name`; throws when the numbers lack it. */
export function backgroundValues(
  backgrounds: Readonly<Record<string, BackgroundNumbers>>,
  name: string,
): BackgroundNumbers {
  const values = backgrounds[name]
  if (values === undefined) throw new Error(`the numbers list no background ${name}`)
  return values
}
