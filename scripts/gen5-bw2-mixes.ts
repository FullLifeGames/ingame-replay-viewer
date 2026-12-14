// The mixes of the set's places (#179), from pokebw2's background table at its pin. A row of the
// table (types.json) gives a backdrop and a ground for each terrain, and a tile class picks the
// terrain (TILE_CLASS_BATTLE_TERRAINS in map_attr.c). Where the row of a zone's background shows
// the zone's own backdrop at the terrain of one of the mixes' grounds, on a ground that looks
// like no background of the set, the game makes a mix: the place on that ground. A row with
// seasons makes one in each season. The set lists its mixes by hand (src/gen5/background.ts); this
// module finds the table's, says where each one's numbers come from, and stops by name on a mix
// that the set neither holds nor leaves out, and on one of the set that the table does not make.
// The errors show no number.
import { MIX_GROUNDS, type MixGround, mixGround } from '../src/gen5/background.ts'
import { bw2Error } from './gen5-bw2-error.ts'

/** The tile class of each mix's ground. The ground's word says what the frame shows: water is the
 * surf's, the splashes lie on the shore's sand, and the puddles on a ring of grass or snow around
 * bare earth. */
export const MIX_TILES: Readonly<Record<MixGround, string>> = {
  grass: 'TILE_CLASS_GRASS',
  sand: 'TILE_CLASS_SAND',
  water: 'TILE_CLASS_WATER',
  snow: 'TILE_CLASS_SNOW',
  ripples: 'TILE_CLASS_RIPPLE_WATER',
  shore: 'TILE_CLASS_SPLASH_WATER',
  earth: 'TILE_CLASS_PUDDLE',
  ice: 'TILE_CLASS_ICE',
  leaves: 'TILE_CLASS_FALLEN_LEAVES',
}

/** The seasons' constants by the word a name holds. */
const SEASONS = {
  spring: 'SEASON_SPRING',
  summer: 'SEASON_SUMMER',
  autumn: 'SEASON_AUTUMN',
  winter: 'SEASON_WINTER',
} as const
type SeasonWord = keyof typeof SEASONS
type Season = (typeof SEASONS)[SeasonWord]

/** Where a background's numbers come from: its zone, the tile class of its ground and its
 * season. */
export interface ZoneSource {
  zone: string
  tile: string
  season: Season
}

/** Why a snow mix outside winter leaves. */
const NO_SNOW = 'its ground shows a ring of grass around bare earth, no snow'

/** Why the forest's snow mix leaves in its other seasons too: they show the one ground of spring. */
const FOREST_NO_SNOW = `${NO_SNOW}, as in spring`

/** Why the earth mixes of a place with no seasons in its backdrop leave. */
const EARTH_NO_SEASON = `its place's backdrop has no seasons, so only the ring's shade differs from the spring look`

/** Why the earth mixes of the forest and the bay in winter leave. */
const EARTH_ONLY_SNOW = 'its ring is snow, and nothing else in the place shows winter'

/** The mixes the table makes that the set leaves out, each with its reason in words: the snow mixes
 * by their frames of 7 December 2026, the earth mixes by their frames of 14 December 2026, and the
 * forest's snow mixes outside spring by the table, which gives them spring's ground. A mix left out
 * claims no look. */
export const MIX_LEFT_OUT: Readonly<Record<string, string>> = {
  route_19_snow: NO_SNOW,
  route_19_summer_snow: NO_SNOW,
  route_19_autumn_snow: NO_SNOW,
  castelia_city_snow: NO_SNOW,
  aspertia_city_summer_snow: NO_SNOW,
  aspertia_city_autumn_snow: NO_SNOW,
  lostlorn_forest_snow: NO_SNOW,
  lostlorn_forest_summer_snow: FOREST_NO_SNOW,
  lostlorn_forest_autumn_snow: FOREST_NO_SNOW,
  lostlorn_forest_winter_snow: FOREST_NO_SNOW,
  giant_chasm_snow: NO_SNOW,
  giant_chasm_summer_snow: NO_SNOW,
  giant_chasm_autumn_snow: NO_SNOW,
  desert_resort_earth:
    'it reads as desert_resort, whose own ground shows the same ring of grass around bare earth',
  lostlorn_forest_winter_earth: EARTH_ONLY_SNOW,
  undella_bay_winter_earth: EARTH_ONLY_SNOW,
  lostlorn_forest_summer_earth: EARTH_NO_SEASON,
  lostlorn_forest_autumn_earth: EARTH_NO_SEASON,
  undella_bay_summer_earth: EARTH_NO_SEASON,
  undella_bay_autumn_earth: EARTH_NO_SEASON,
  giant_chasm_summer_earth: EARTH_NO_SEASON,
  giant_chasm_autumn_earth: EARTH_NO_SEASON,
}

/** The source of a base in spring, in the season that `rest` ends in. */
function inSeason(rest: string, zoneSource: (name: string) => ZoneSource | undefined) {
  const [, stem = '', word = ''] = /^(.*)_(summer|autumn|winter)$/.exec(rest) ?? []
  const spring = zoneSource(stem)
  if (spring?.season !== 'SEASON_SPRING') return undefined
  return { ...spring, season: SEASONS[word as SeasonWord] }
}

/** Where the mix `name` takes its numbers: its base's zone and season, or a season of its own after
 * a base in spring, on the tile class of its ground. `zoneSource` gives the source of a zone's
 * background of the set by name. */
export function mixSource(
  name: string,
  zoneSource: (name: string) => ZoneSource | undefined,
): ZoneSource {
  const ground = mixGround(name)
  const rest = ground === undefined ? name : name.slice(0, -ground.length - 1)
  const source = zoneSource(rest) ?? inSeason(rest, zoneSource)
  if (ground === undefined || source === undefined) {
    throw bw2Error(`the set holds no base of the mix ${name}`)
  }
  return { ...source, tile: MIX_TILES[ground] }
}

/** What a source shows: its backdrop alone, and the whole look. */
interface Shown {
  backdrop: string
  look: string
}

/** What the walk reads. */
export interface MixTables {
  /** The set's backgrounds of a zone that are no mix, by name with their source. */
  bases: readonly (readonly [string, ZoneSource])[]
  /** Whether a zone's row has seasons. */
  seasonal: (zone: string) => boolean
  /** The terrain of a tile class. */
  terrain: (tile: string) => number
  /** What `source` shows, or undefined where the table lacks its backdrop or its ground. */
  shows: (source: ZoneSource) => Shown | undefined
  /** The set's backgrounds that are no mix, by their look. */
  looks: ReadonlyMap<string, string>
}

/** What the walk found under a mix's name: a mix, or why there is none. */
export type Verdict = { mix: true } | { reason: string }

/** The seasons a walk from `source` visits: its own, and every one of a row with seasons after a
 * base in spring. */
function seasonsOf(source: ZoneSource, seasonal: boolean): [SeasonWord, Season][] {
  const all = Object.entries(SEASONS) as [SeasonWord, Season][]
  if (source.season === 'SEASON_SPRING' && seasonal) return all
  return all.filter(([, season]) => season === source.season)
}

/** Every place the walk looks at: each base in each of its seasons on each ground of another
 * terrain, with the base's own source in that season. */
function candidatesOf(tables: MixTables) {
  return tables.bases.flatMap(([base, source]) =>
    seasonsOf(source, tables.seasonal(source.zone)).flatMap(([word, season]) =>
      MIX_GROUNDS.filter(
        (ground) => tables.terrain(MIX_TILES[ground]) !== tables.terrain(source.tile),
      ).map((ground) => ({
        name: season === source.season ? `${base}_${ground}` : `${base}_${word}_${ground}`,
        home: { ...source, season },
        source: { ...source, season, tile: MIX_TILES[ground] },
      })),
    ),
  )
}

/** The verdict at each place the walk looks at, by the mix's name: a mix shows its base's backdrop
 * in that season and looks like no background of the set and no mix found before it. A mix that
 * `leftOut` names claims no look: another ground's word may name that look better. */
export function mixesOf(
  tables: MixTables,
  leftOut: Readonly<Record<string, string>> = MIX_LEFT_OUT,
): Map<string, Verdict> {
  const verdicts = new Map<string, Verdict>()
  const seen = new Map(tables.looks)
  for (const { name, home, source } of candidatesOf(tables)) {
    const here = tables.shows(source)
    const other = here === undefined ? undefined : seen.get(here.look)
    let verdict: Verdict = { mix: true }
    if (here === undefined || here.backdrop !== tables.shows(home)?.backdrop) {
      verdict = { reason: 'it shows another backdrop' }
    } else if (other !== undefined) verdict = { reason: `it looks like ${other}` }
    else if (!(name in leftOut)) seen.set(here.look, name)
    if (!verdicts.has(name)) verdicts.set(name, verdict)
  }
  return verdicts
}

/** Throws by name on a mix that the set holds and leaves out, on one left out that the table does
 * not make, on one of the set that the table does not make, with the reason, and on one that the
 * table makes and the set neither holds nor leaves out. */
export function checkMixes(
  set: readonly string[],
  verdicts: ReadonlyMap<string, Verdict>,
  leftOut: Readonly<Record<string, string>> = MIX_LEFT_OUT,
): void {
  for (const name of Object.keys(leftOut)) {
    if (set.includes(name)) throw bw2Error(`the set holds ${name} and leaves it out`)
    if (!('mix' in (verdicts.get(name) ?? {}))) {
      throw bw2Error(`the table makes no mix ${name}, which the set leaves out`)
    }
  }
  for (const name of set) {
    const verdict = verdicts.get(name) ?? { reason: 'no background of the set is its base' }
    if ('reason' in verdict) throw bw2Error(`the table makes no mix ${name}: ${verdict.reason}`)
  }
  const more = [...verdicts].find(
    ([name, verdict]) => 'mix' in verdict && !set.includes(name) && !(name in leftOut),
  )
  if (more !== undefined) {
    throw bw2Error(`the table makes the mix ${more[0]}, which the set neither holds nor leaves out`)
  }
}
