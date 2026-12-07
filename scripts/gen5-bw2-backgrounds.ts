// The battle backgrounds of Black 2 (#144, #161), from pokebw2 at its pin: for each background of
// the set (src/gen5/background.ts), its row of the background table, its terrain, its season, its
// variant, and the constant of its zone, whose area light a lit background takes. A zone names its
// row as `battle_bg` (res/field/zones/<zone>.json); the table (types.json) gives a row's backdrop
// and ground by terrain (`fields`, `stages`). The terrain is a tile class's in
// TILE_CLASS_BATTLE_TERRAINS (map_attr.c): a path's, where a trainer spots the player, or the
// grass's, which turns with the season. The backgrounds that no zone names come from the game's own
// setups of special battles (gen5-bw2-battle-rooms.ts), and the film sets of Pokéstar Studios from
// places past the end of the rows' lists (gen5-bw2-studio.ts). A mix takes its base's zone and
// season on the tile class of its ground (gen5-bw2-mixes.ts). Part of build/gen5/bw2.json under
// `entry.backgrounds`; the errors name backgrounds, zones, files and tables and show no number of
// pokebw2.
import {
  type BackgroundName,
  BACKGROUNDS,
  isFilmSet,
  isMix,
  type MixName,
} from '../src/gen5/background.ts'
import type { BackgroundNumbers } from '../src/gen5/bw2-numbers.ts'
import {
  type BackgroundRow,
  battleRooms,
  inside,
  type Room,
  ROOM_SOURCES,
  type RoomName,
} from './gen5-bw2-battle-rooms.ts'
import { closingBrace, enumAround, literal } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { parsed } from './gen5-bw2-json.ts'
import {
  checkMixes,
  mixesOf,
  mixSource,
  type MixTables,
  type ZoneSource,
} from './gen5-bw2-mixes.ts'
import {
  backdropReader,
  groundReader,
  type Resources,
  type StudioName,
  studioPlaces,
  type StudioTables,
} from './gen5-bw2-studio.ts'
import { listConstants } from './gen5-bw2-trainer.ts'

/** The files the reader takes, by role, besides the zones' own files. */
export const BACKGROUND_SOURCES = {
  types: 'res/battle/backgrounds/types.json',
  fields: 'res/battle/backgrounds/fields.json',
  stages: 'res/battle/backgrounds/stages.json',
  tileTerrains: 'src/field/map/map_attr.c',
  seasons: 'include/system/season.h',
  zoneList: 'generated/zones.txt',
  ...ROOM_SOURCES,
}

/** A trainer battle on a path of `zone`, in spring. */
const path = (zone: string): ZoneSource => ({
  zone,
  tile: 'TILE_CLASS_NORMAL',
  season: 'SEASON_SPRING',
})
/** A battle in the grass of `zone`, which shows the season. */
const grass = (zone: string, season: ZoneSource['season']): ZoneSource => ({
  zone,
  tile: 'TILE_CLASS_GRASS',
  season,
})

/** The source of each background whose row its zone names, but the mixes. */
const ZONE_BACKGROUNDS: Record<
  Exclude<BackgroundName, RoomName | StudioName | MixName>,
  ZoneSource
> = {
  route_19: path('route_19'),
  castelia_city: path('castelia_city'),
  lostlorn_forest: path('lostlorn_forest'),
  clay_tunnel: path('clay_tunnel'),
  giant_chasm: path('giant_chasm'),
  undella_bay: path('undella_bay'),
  desert_resort: path('desert_resort'),
  pokemon_league_9: path('pokemon_league_9'),
  castelia_city_gym: path('castelia_city_gym'),
  mistralton_cave: path('mistralton_cave'),
  pokemon_league_5: path('pokemon_league_5'),
  pokemon_league_6: path('pokemon_league_6'),
  pokemon_league_7: path('pokemon_league_7'),
  pokemon_league_8: path('pokemon_league_8'),
  ns_castle_5: path('ns_castle_5'),
  dragonspiral_tower_9: path('dragonspiral_tower_9'),
  route_19_summer: grass('route_19', 'SEASON_SUMMER'),
  route_19_autumn: grass('route_19', 'SEASON_AUTUMN'),
  route_19_winter: grass('route_19', 'SEASON_WINTER'),
  aspertia_city_summer: grass('aspertia_city', 'SEASON_SUMMER'),
  aspertia_city_autumn: grass('aspertia_city', 'SEASON_AUTUMN'),
  aspertia_city_winter: grass('aspertia_city', 'SEASON_WINTER'),
}

/** The source of what the game's own setup leaves to the zone. The setup gives the row of all but
 * the brush strokes, which take the gym's, a row without a light. */
const ROOM_ZONES: Record<RoomName, ZoneSource> = {
  tournament: path('driftveil_city'),
  tournament_final: path('driftveil_city'),
  competition: path('driftveil_city'),
  ghetsis: path('giant_chasm_6'),
  black_tower_1: path('black_tower'),
  black_tower_2: path('black_tower'),
  black_tower_3: path('black_tower'),
  black_tower_4: path('black_tower'),
  white_treehollow_1: path('white_treehollow'),
  white_treehollow_2: path('white_treehollow'),
  white_treehollow_3: path('white_treehollow'),
  white_treehollow_4: path('white_treehollow'),
  brush: path('castelia_city_gym'),
}

/** The zone of every film set: the gym, whose floor on a path lies under the Pokémon there. */
const FILM_ZONE = path('castelia_city_gym')
const isFilm = (name: BackgroundName): name is StudioName => isFilmSet(name)

/** The source of a zone's background of the set that is no mix, by name. */
const zoneSource = (name: string): ZoneSource | undefined =>
  Object.hasOwn(ZONE_BACKGROUNDS, name)
    ? ZONE_BACKGROUNDS[name as keyof typeof ZONE_BACKGROUNDS]
    : undefined

function sourceOf(name: BackgroundName): ZoneSource {
  if (isFilm(name)) return FILM_ZONE
  return isMix(name) ? mixSource(name, zoneSource) : { ...ZONE_BACKGROUNDS, ...ROOM_ZONES }[name]
}

/** The file of each zone that names a row of the set, by the zone's name. */
export const ZONE_FILES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.values(ZONE_BACKGROUNDS).map(({ zone }) => [zone, `res/field/zones/${zone}.json`]),
)

/** The texts of BACKGROUND_SOURCES by role, and each zone's file by the zone's name. */
export type BackgroundInput = Record<keyof typeof BACKGROUND_SOURCES, string> & {
  zones: Readonly<Record<string, string>>
}

const TERRAIN_TABLE = 'TILE_CLASS_BATTLE_TERRAINS'

/** The list under `key` of the JSON file that holds it. */
function listOf(input: BackgroundInput, key: 'types' | 'fields' | 'stages'): unknown[] {
  const file = BACKGROUND_SOURCES[key]
  const list = (parsed(input[key], file) as Record<string, unknown> | null)?.[key]
  if (!Array.isArray(list)) throw bw2Error(`${file} holds no list ${key}`)
  return list
}

/** The background table's rows, checked: each lists a backdrop and a ground by terrain. */
function rowsOf(input: BackgroundInput): BackgroundRow[] {
  const rows = listOf(input, 'types') as (BackgroundRow | null)[]
  if (rows.some((row) => !Array.isArray(row?.fields) || !Array.isArray(row.stages))) {
    throw bw2Error(`${BACKGROUND_SOURCES.types} holds a row without fields or stages`)
  }
  return rows as BackgroundRow[]
}

/** The terrain of each tile class in TILE_CLASS_BATTLE_TERRAINS. */
function tileTerrainsOf(source: string): Record<string, number> {
  const opener = new RegExp(`\\b${TERRAIN_TABLE}\\s*(?:\\[[^\\]]*\\]\\s*)*=\\s*\\{`).exec(source)
  const open = opener === null ? -1 : opener.index + opener[0].length - 1
  const body = open < 0 ? '' : source.slice(open + 1, closingBrace(source, open) - 1)
  return Object.fromEntries(
    [...body.matchAll(/\{\s*(\w+)\s*,\s*(\w+)\s*\}/g)].map(([, tile = '', given = '']) => {
      const terrain = literal(given)
      if (terrain === undefined) throw bw2Error(`${TERRAIN_TABLE} gives ${tile} no plain number`)
      return [tile, terrain]
    }),
  )
}

/** The film sets' places, on the gym's floor. */
function filmsOf(input: BackgroundInput, tables: StudioTables, terrains: Record<string, number>) {
  const row = tables.rows[battleBg(input, FILM_ZONE.zone)]
  const floor = row?.stages[valueIn(terrains, FILM_ZONE.tile, TERRAIN_TABLE)]
  return studioPlaces(BACKGROUNDS.filter(isFilm), tables, Number(floor))
}

/** The tables that every background reads, and what a backdrop and a ground show in a variant. */
function tablesOf(input: BackgroundInput) {
  const rows = rowsOf(input)
  const fields = listOf(input, 'fields') as Resources[]
  const stages = listOf(input, 'stages') as Resources[]
  const tileTerrains = tileTerrainsOf(input.tileTerrains)
  const rooms = battleRooms(input, { rows, backdrops: fields.length, tileTerrains })
  const films = filmsOf(input, { rows, fields, stages }, tileTerrains)
  return {
    rows,
    backdrops: fields.length,
    grounds: stages.length,
    tileTerrains,
    seasons: enumAround(input.seasons, 'SEASON_SPRING'),
    zones: listConstants(input.zoneList),
    rooms: { ...rooms, ...films } as Record<string, Room>,
    backdropModel: backdropReader(fields).model,
    groundModels: groundReader(stages, true),
  }
}

type Tables = ReturnType<typeof tablesOf>

/** The zone's `battle_bg`. */
function battleBg(input: BackgroundInput, zone: string): number {
  const text = input.zones[zone]
  if (text === undefined) throw bw2Error(`the input holds no zone file of ${zone}`)
  const bg = (parsed(text, ZONE_FILES[zone] ?? zone) as Record<string, unknown> | null)?.battle_bg
  if (!Number.isInteger(bg)) throw bw2Error(`the zone ${zone} names no battle_bg`)
  return bg as number
}

/** The value under `name` in what `table` names. */
function valueIn(values: Readonly<Record<string, number>>, name: string, table: string): number {
  const value = values[name]
  if (value === undefined) throw bw2Error(`${table} has no ${name}`)
  return value
}

/** The numbers of a background from `source`, but what the game's own setup gives (`room`). */
function numbersFrom(input: BackgroundInput, tables: Tables, source: ZoneSource, room: Room = {}) {
  const { zone, tile, season } = source
  return {
    bgType: room.bgType ?? battleBg(input, zone),
    terrain: room.terrain ?? valueIn(tables.tileTerrains, tile, TERRAIN_TABLE),
    zoneId: valueIn(tables.zones, `ZONE_${zone.toUpperCase()}`, 'the zone list'),
    season: room.season ?? valueIn(tables.seasons, season, "the seasons' enum"),
    alternateFieldVariant: room.alternateFieldVariant ?? false,
  }
}

/** What `numbers` show: the backdrop's model in the variant that the row's seasons pick, and the
 * whole look with the ground's models, the row's light and the setup's variant flag. Animations
 * stay out: a season whose variant lacks one shows the same place without it. Where the table
 * lacks a part, what it lacks, in words. */
function sceneAt(tables: Tables, numbers: BackgroundNumbers) {
  const { bgType, terrain, season, alternateFieldVariant } = numbers
  const row = tables.rows[bgType]
  if (row === undefined) return 'has no row in the background table'
  const [backdrop, ground] = [row.fields[terrain], row.stages[terrain]]
  if (!inside(backdrop, tables.backdrops)) return 'shows no backdrop'
  if (!inside(ground, tables.grounds)) return 'shows no ground'
  const variant = row.seasonal === true ? season : 0
  const shown = String(tables.backdropModel(Number(backdrop), variant))
  const parts = [shown, 'on', tables.groundModels(Number(ground), variant), row.light === true]
  return { backdrop: shown, look: [...parts, alternateFieldVariant].join(' ') }
}

/** What `numbers` show, checked to be there; `name` labels the errors. */
function sceneOf(tables: Tables, name: string, numbers: BackgroundNumbers) {
  const scene = sceneAt(tables, numbers)
  if (typeof scene === 'string') throw bw2Error(`${name} ${scene}`)
  return scene
}

/** What the background `name` shows, as one text, checked: a season needs a row with seasons. A
 * film set's place was found by what it shows. */
function lookOf(tables: Tables, name: BackgroundName, numbers: BackgroundNumbers): string {
  const { shown } = tables.rooms[name] ?? {}
  if (shown !== undefined) return shown
  const { look } = sceneOf(tables, name, numbers)
  if (sourceOf(name).season !== 'SEASON_SPRING' && tables.rows[numbers.bgType]?.seasonal !== true) {
    throw bw2Error(`${name} has no seasons`)
  }
  return look
}

/** The walk over the mixes' places, from the set's zones and the looks of its backgrounds. */
function walkOf(input: BackgroundInput, tables: Tables, looks: Map<string, string>): MixTables {
  return {
    bases: Object.entries(ZONE_BACKGROUNDS),
    seasonal: (zone) => tables.rows[battleBg(input, zone)]?.seasonal === true,
    terrain: (tile) => valueIn(tables.tileTerrains, tile, TERRAIN_TABLE),
    shows: (source) => {
      const scene = sceneAt(tables, numbersFrom(input, tables, source))
      return typeof scene === 'string' ? undefined : scene
    },
    looks: new Map([...looks].filter(([, name]) => !isMix(name as BackgroundName))),
  }
}

/** Each background of BACKGROUNDS by name with its numbers, checked: each shows a backdrop and a
 * ground, a season changes its look, no two show the same, and the set holds every mix that the
 * table makes but those it leaves out, and no other. */
export function backgroundNumbers(input: BackgroundInput): Record<string, BackgroundNumbers> {
  const tables = tablesOf(input)
  const looks = new Map<string, string>()
  const numbers = BACKGROUNDS.map((name) => {
    const values = numbersFrom(input, tables, sourceOf(name), tables.rooms[name])
    const look = lookOf(tables, name, values)
    const other = looks.get(look)
    if (other !== undefined) throw bw2Error(`${other} and ${name} look the same`)
    looks.set(look, name)
    return [name, values] as const
  })
  checkMixes(BACKGROUNDS.filter(isMix), mixesOf(walkOf(input, tables, looks)))
  return Object.fromEntries(numbers)
}
