// The battle background of a replay in Black 2 (#144, #161). The set is a list of backgrounds by
// name: a zone's background goes by pokebw2's file name of the zone (res/field/zones/), with the
// season behind it where the season is not spring, and a background that no zone names goes by
// words of ours. A mix (#179) is a zone's background on another of the game's grounds under the
// Pokémon (MIX_GROUNDS below), where the game's table shows the zone's own backdrop on that
// ground. It goes by its base's name and the ground, with the season after a base in spring that
// the mix is not in (giant_chasm_winter_snow). A film set of Pokéstar Studios goes by
// studio_<set>_<look>, both our own count in the order of pokebw2's list of backdrops, which names
// no film. scripts/gen5-bw2-backgrounds.ts holds the source of each one and reads its numbers into
// build/gen5/bw2.json. Each kind of format has a group of places (#222). A replay's ID picks a
// place of its kind's group and then one of the place's looks, so the page and the run script give
// one replay the same background every time, with no state.
import type { BattleScript } from '../script/events.ts'
import { type FormatKind, formatKind } from '../script/format-group.ts'
import { idNumber } from '../script/replay-id.ts'
import type { BackgroundNumbers } from './bw2-numbers.ts'

/** The set by place, each with its looks: its seasons, the colours of a tower's lights, a film
 * set's weather or lights, and after them its mixes, ground by ground and season by season. It
 * holds every battle background of the game that plays whole and looks like no other of the set
 * (docs/gen5-backend.md names the ones left out). A change of the order, of the number of places
 * or of a place's looks moves replays to other backgrounds. The names stand here by hand: the
 * @pkmn libraries hold no battle backgrounds, and the generator checks each one against pokebw2. */
export const PLACES = [
  [
    'route_19',
    'route_19_summer',
    'route_19_autumn',
    'route_19_winter',
    'route_19_grass',
    'route_19_sand',
    'route_19_water',
    'route_19_summer_sand',
    'route_19_summer_water',
    'route_19_autumn_sand',
    'route_19_autumn_water',
    'route_19_winter_sand',
    'route_19_winter_water',
    'route_19_winter_snow',
    'route_19_ripples',
    'route_19_summer_ripples',
    'route_19_autumn_ripples',
    'route_19_winter_ripples',
    'route_19_earth',
    'route_19_summer_earth',
    'route_19_autumn_earth',
    'route_19_ice',
    'route_19_summer_ice',
    'route_19_autumn_ice',
    'route_19_winter_ice',
    'route_19_leaves',
    'route_19_summer_leaves',
    'route_19_autumn_leaves',
    'route_19_winter_leaves',
  ],
  [
    'castelia_city',
    'aspertia_city_summer',
    'aspertia_city_autumn',
    'aspertia_city_winter',
    'castelia_city_grass',
    'castelia_city_sand',
    'castelia_city_water',
    'aspertia_city_summer_sand',
    'aspertia_city_summer_water',
    'aspertia_city_autumn_sand',
    'aspertia_city_autumn_water',
    'aspertia_city_winter_sand',
    'aspertia_city_winter_water',
    'aspertia_city_winter_snow',
    'castelia_city_ripples',
    'aspertia_city_summer_ripples',
    'aspertia_city_autumn_ripples',
    'aspertia_city_winter_ripples',
    'castelia_city_earth',
    'aspertia_city_summer_earth',
    'aspertia_city_autumn_earth',
    'castelia_city_ice',
    'aspertia_city_summer_ice',
    'aspertia_city_autumn_ice',
    'aspertia_city_winter_ice',
    'castelia_city_leaves',
    'aspertia_city_summer_leaves',
    'aspertia_city_autumn_leaves',
    'aspertia_city_winter_leaves',
  ],
  [
    'lostlorn_forest',
    'lostlorn_forest_grass',
    'lostlorn_forest_sand',
    'lostlorn_forest_water',
    'lostlorn_forest_ripples',
    'lostlorn_forest_earth',
    'lostlorn_forest_ice',
    'lostlorn_forest_leaves',
  ],
  [
    'clay_tunnel',
    'clay_tunnel_grass',
    'clay_tunnel_sand',
    'clay_tunnel_water',
    'clay_tunnel_ripples',
    'clay_tunnel_earth',
    'clay_tunnel_ice',
    'clay_tunnel_leaves',
  ],
  [
    'giant_chasm',
    'giant_chasm_grass',
    'giant_chasm_sand',
    'giant_chasm_water',
    'giant_chasm_winter_snow',
    'giant_chasm_ripples',
    'giant_chasm_earth',
    'giant_chasm_ice',
    'giant_chasm_leaves',
  ],
  [
    'undella_bay',
    'undella_bay_grass',
    'undella_bay_ripples',
    'undella_bay_shore',
    'undella_bay_earth',
    'undella_bay_ice',
    'undella_bay_leaves',
  ],
  [
    'desert_resort',
    'desert_resort_grass',
    'desert_resort_sand',
    'desert_resort_water',
    'desert_resort_ripples',
    'desert_resort_ice',
    'desert_resort_leaves',
  ],
  [
    'castelia_city_gym',
    'castelia_city_gym_grass',
    'castelia_city_gym_sand',
    'castelia_city_gym_water',
    'castelia_city_gym_ripples',
    'castelia_city_gym_earth',
    'castelia_city_gym_ice',
    'castelia_city_gym_leaves',
  ],
  [
    'mistralton_cave',
    'mistralton_cave_grass',
    'mistralton_cave_sand',
    'mistralton_cave_water',
    'mistralton_cave_ripples',
    'mistralton_cave_earth',
    'mistralton_cave_ice',
    'mistralton_cave_leaves',
  ],
  ['pokemon_league_5'],
  ['pokemon_league_6'],
  ['pokemon_league_7'],
  ['pokemon_league_8'],
  ['pokemon_league_9'],
  ['ns_castle_5'],
  ['dragonspiral_tower_9'],
  ['tournament', 'tournament_final'],
  ['competition'],
  ['ghetsis'],
  ['black_tower_1', 'black_tower_2', 'black_tower_3', 'black_tower_4'],
  ['white_treehollow_1', 'white_treehollow_2', 'white_treehollow_3', 'white_treehollow_4'],
  ['brush'],
  // Film sets: the amusement park in the evening and at night.
  [
    'studio_2_1',
    'studio_2_2',
    'studio_2_3',
    'studio_2_4',
    'studio_2_5',
    'studio_7_1',
    'studio_7_2',
    'studio_7_3',
    'studio_7_4',
  ],
  // The street, by day and at night.
  [
    'studio_3_1',
    'studio_3_2',
    'studio_3_3',
    'studio_3_4',
    'studio_3_5',
    'studio_12_1',
    'studio_12_2',
    'studio_12_3',
  ],
  // The city of the future.
  ['studio_4_1', 'studio_4_2'],
  // The beach.
  ['studio_5_1', 'studio_5_2', 'studio_5_3'],
  // The harbour.
  ['studio_6_1', 'studio_6_2', 'studio_6_3', 'studio_6_4'],
  // The dungeon cell.
  ['studio_8_1', 'studio_8_2', 'studio_8_3', 'studio_8_4'],
  // The graveyard.
  ['studio_9_1', 'studio_9_2', 'studio_9_3', 'studio_9_4', 'studio_9_5'],
  // The laboratory.
  ['studio_10_3', 'studio_10_4', 'studio_10_5'],
  // The living room.
  ['studio_11_1', 'studio_11_2', 'studio_11_3', 'studio_11_4', 'studio_11_5'],
  // Above the clouds and in space.
  ['studio_13_1', 'studio_13_2', 'studio_13_3'],
] as const

/** A place of the set, by its first look. */
export type PlaceName = (typeof PLACES)[number][0]

/** The places of each kind of format (#222). A place stands in one group, and the first is the
 * kind's own: a battle without an ID plays on it. */
export const KIND_PLACES: Readonly<Record<FormatKind, readonly [PlaceName, ...PlaceName[]]>> = {
  ou: [
    'pokemon_league_5',
    'pokemon_league_6',
    'pokemon_league_7',
    'pokemon_league_8',
    'pokemon_league_9',
  ],
  ubers: ['ns_castle_5', 'dragonspiral_tower_9', 'giant_chasm', 'ghetsis'],
  doubles: ['castelia_city_gym', 'tournament', 'competition'],
  random: [
    'route_19',
    'castelia_city',
    'lostlorn_forest',
    'clay_tunnel',
    'undella_bay',
    'desert_resort',
    'mistralton_cave',
  ],
  other: [
    'black_tower_1',
    'white_treehollow_1',
    'brush',
    'studio_2_1',
    'studio_3_1',
    'studio_4_1',
    'studio_5_1',
    'studio_6_1',
    'studio_8_1',
    'studio_9_1',
    'studio_10_3',
    'studio_11_1',
    'studio_13_1',
  ],
}

/** Every background of the set, place by place. */
export const BACKGROUNDS = PLACES.flat()

/** A background of the set, by name. */
export type BackgroundName = (typeof BACKGROUNDS)[number]

/** The grounds a mix puts under the Pokémon, by the word its name ends in. The walk over the
 * game's table takes them in this order, and the first ground that shows a look gives its name. */
export const MIX_GROUNDS = [
  'grass',
  'sand',
  'water',
  'snow',
  'ripples',
  'shore',
  'earth',
  'ice',
  'leaves',
] as const

/** A ground that a mix puts under the Pokémon. */
export type MixGround = (typeof MIX_GROUNDS)[number]

/** The mixes of the set. */
export type MixName = Extract<BackgroundName, `${string}_${MixGround}`>

/** The ground that the name of a mix ends in, or undefined for a name that is no mix. */
export const mixGround = (name: string): MixGround | undefined =>
  MIX_GROUNDS.find((ground) => name.endsWith(`_${ground}`))

/** True for a mix of the set. */
export const isMix = (name: BackgroundName): name is MixName => mixGround(name) !== undefined

/** True for a film set of Pokéstar Studios. */
export const isFilmSet = (name: string): boolean => name.startsWith('studio_')

/** The hour a lit background takes its zone's light at: noon, ours (#144, plan D2). */
export const BACKGROUND_HOUR = 12

/**
 * The background that the replay `id` plays on: the ID's number (replay-id.ts) modulo the places of
 * the battle's kind picks the place, and the quotient modulo the place's looks picks the look. So
 * every place of a kind takes the same share of its replays, however many looks it has. Without an
 * ID it is the first look of the kind's first place.
 */
export function backgroundOf(
  script: Pick<BattleScript, 'format' | 'doubles'>,
  id?: string,
): BackgroundName {
  const places = KIND_PLACES[formatKind(script)]
  if (id === undefined) return places[0]
  const number = idNumber(id)
  const place = places[number % places.length]
  const looks: readonly BackgroundName[] = PLACES.find(([first]) => first === place) ?? PLACES[0]
  return looks[Math.floor(number / places.length) % looks.length] as BackgroundName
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
