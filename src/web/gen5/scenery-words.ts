// The words of Black 2's sceneries in the panel of the Gen 5 page (#273): the four groups of
// places, each place's name and each look's. The set itself is ../../gen5/background.ts, and these
// words are ours, by hand. A look takes its word from its name where the name says it, the season
// and the ground of a mix; the towers, the tournament and the film sets have theirs by hand, from
// what docs/gen5-backend.md says of each.
import {
  type BackgroundName,
  mixGround,
  type MixGround,
  type PlaceName,
  PLACES,
} from '../../gen5/background.ts'

/** The first row of the list, which leaves the scenery to the battle's format and ID. */
export const AS_GIVEN = 'As the battle gives it'

/** The groups of places, in the list's order. */
export const SCENERY_GROUPS = ['League', 'Arenas', 'Outdoors and caves', 'Film sets'] as const

type SceneryGroup = (typeof SCENERY_GROUPS)[number]

interface PlaceWords {
  readonly group: SceneryGroup
  readonly word: string
}

const league = (word: string): PlaceWords => ({ group: 'League', word })
const arena = (word: string): PlaceWords => ({ group: 'Arenas', word })
const outdoors = (word: string): PlaceWords => ({ group: 'Outdoors and caves', word })
const filmSet = (word: string): PlaceWords => ({ group: 'Film sets', word })

/** Each place's group and name, by the place's first look. */
export const PLACE_WORDS: Readonly<Record<PlaceName, PlaceWords>> = {
  route_19: outdoors('Route 19'),
  castelia_city: outdoors('City'),
  lostlorn_forest: outdoors('Lostlorn Forest'),
  clay_tunnel: outdoors('Clay Tunnel'),
  giant_chasm: outdoors('Giant Chasm'),
  undella_bay: outdoors('Undella Bay'),
  desert_resort: outdoors('Desert Resort'),
  castelia_city_gym: arena('Castelia Gym'),
  mistralton_cave: outdoors('Mistralton Cave'),
  pokemon_league_5: league("Shauntal's room"),
  pokemon_league_6: league("Grimsley's room"),
  pokemon_league_7: league("Marshal's room"),
  pokemon_league_8: league("Caitlin's room"),
  pokemon_league_9: league("Iris's room"),
  ns_castle_5: arena("N's Castle"),
  dragonspiral_tower_9: arena('Dragonspiral Tower'),
  tournament: arena('Tournament'),
  competition: arena('Competition'),
  ghetsis: arena("Ghetsis's cave"),
  black_tower_1: arena('Black Tower'),
  white_treehollow_1: arena('White Treehollow'),
  brush: arena('Brush strokes'),
  studio_2_1: filmSet('Amusement park'),
  studio_3_1: filmSet('Street'),
  studio_4_1: filmSet('City of the future'),
  studio_5_1: filmSet('Beach'),
  studio_6_1: filmSet('Harbour at night'),
  studio_8_1: filmSet('Dungeon cell'),
  studio_9_1: filmSet('Graveyard'),
  studio_10_3: filmSet('Laboratory'),
  studio_11_1: filmSet('Living room'),
  studio_13_1: filmSet('Sky and space'),
}

/** The places of `group`, in the order of its tiles. */
export const placesIn = (group: SceneryGroup): (typeof PLACES)[number][] =>
  PLACES.filter(([first]) => PLACE_WORDS[first].group === group)

/** The places in the order of the list, each by its first look. The picture walk takes them in this
 * order, so the pictures appear from the list's top down. */
export const LISTED: readonly PlaceName[] = SCENERY_GROUPS.flatMap(placesIn).map(([first]) => first)

/** The looks that their names don't describe. */
const BY_HAND: Partial<Record<BackgroundName, string>> = {
  tournament: 'First rounds',
  tournament_final: 'Final',
  black_tower_1: 'Blue light',
  black_tower_2: 'Green light',
  black_tower_3: 'Yellow light',
  black_tower_4: 'Red light',
  white_treehollow_1: 'Blue lights',
  white_treehollow_2: 'Green lights',
  white_treehollow_3: 'Orange lights',
  white_treehollow_4: 'Red lights',
  studio_2_1: 'Evening, with visitors',
  studio_2_2: 'Evening, empty',
  studio_2_3: 'Evening, with a crowd',
  studio_2_4: 'Evening, with hearts',
  studio_2_5: 'Evening, with roses',
  studio_7_1: 'Night, under spirals',
  studio_7_2: 'Night, with visitors',
  studio_7_3: 'Night, wrecked in red fog',
  studio_7_4: 'Night, wrecked',
  studio_3_1: 'Day, with a bus',
  studio_3_2: 'Day, empty',
  studio_3_3: 'Day, with roses',
  studio_3_4: 'Day, with hearts',
  studio_3_5: 'Day, under spirals',
  studio_12_1: 'Night, with a bus',
  studio_12_2: 'Night, empty',
  studio_12_3: 'Night, with a police line',
  studio_4_1: 'First crowd',
  studio_4_2: 'Second crowd',
  studio_5_1: 'Under the moon',
  studio_5_2: 'Under the moon, with hearts',
  studio_5_3: 'At sunset, with a wreck',
  studio_6_1: 'With a ship',
  studio_6_2: 'Without the ship',
  studio_6_3: 'With people running',
  studio_6_4: 'Destroyed',
  studio_8_1: 'Purple light',
  studio_8_2: 'Purple light, broken',
  studio_8_3: 'Green light',
  studio_8_4: 'Green light, broken',
  studio_9_1: 'At night',
  studio_9_2: 'At dawn',
  studio_9_3: 'With green flames',
  studio_9_4: 'With coloured waves',
  studio_9_5: 'In red fog',
  studio_10_3: 'With a black puddle',
  studio_10_4: 'Plain',
  studio_10_5: 'With a flickering light',
  studio_11_1: 'Tidy',
  studio_11_2: 'Wrecked',
  studio_11_3: 'Dark, with red fog',
  studio_11_4: 'Dark',
  studio_11_5: 'Dark, with floating furniture',
  studio_13_1: 'Above the clouds',
  studio_13_2: 'In space',
  studio_13_3: 'Beside a black hole',
}

const ON: Readonly<Record<MixGround, string>> = {
  grass: 'on grass',
  sand: 'on sand',
  water: 'on water',
  snow: 'on snow',
  ripples: 'on a pond',
  shore: 'on the shore',
  earth: 'on bare earth',
  ice: 'on ice',
  leaves: 'on leaves',
}

const SEASONS = { summer: 'Summer', autumn: 'Autumn', winter: 'Winter' } as const

/** The season that a name says; a place with seasons says none for spring. */
function seasonOf(name: BackgroundName): string | undefined {
  const said = /_(summer|autumn|winter)(_|$)/.exec(name)?.[1] as keyof typeof SEASONS | undefined
  if (said !== undefined) return SEASONS[said]
  const looks: readonly string[] =
    PLACES.find((place) => (place as readonly string[]).includes(name)) ?? []
  return looks.some((look) => look.endsWith('_summer')) ? 'Spring' : undefined
}

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1)

/** What tells the look `name` from the others of its place. */
export function lookWord(name: BackgroundName): string {
  const word = BY_HAND[name]
  if (word !== undefined) return word
  const season = seasonOf(name)
  const ground = mixGround(name)
  if (ground === undefined) return season ?? 'Usual ground'
  return season === undefined ? capital(ON[ground]) : `${season}, ${ON[ground]}`
}
