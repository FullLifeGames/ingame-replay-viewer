// The invented texts that the backgrounds' spec hands to the reader (#144, #161): every number is
// made up for it, and none is copied from pokebw2. The zones, files, functions and constants carry
// pokebw2's names; the background table, the terrain table, the seasons, the rooms' functions and
// the zone list hold numbers and an order of their own. scripts/gen5-fixtures-real.test.ts holds
// that what the reader computes from them shows no number of build/gen5/bw2.json under the same
// name.
import { type BackgroundInput, ZONE_FILES } from './gen5-bw2-backgrounds.ts'

/** The rows of the invented background table, and the terrains each row lists. */
const ROWS = 48
const TERRAINS = 18
/** The invented terrains: a path's, the mixes' grounds', the tournament's, the two towers' and the
 * two that nothing names. */
const PATH = 9
const GRASS = 11
const SAND = 4
const WATER = 10
const SNOW = 8
const RIPPLES = 16
const SHORE = 13
const EARTH = 17
const ICE = 14
const LEAVES = 15
const TOURNAMENT = 2
const TOWERS = [3, 7]
const UNNAMED = [5, 12]
/** The tile classes of the mixes' grounds by their terrain; the other terrains' are kites. */
const MIX_TILES: Readonly<Record<number, string>> = {
  [SAND]: 'TILE_CLASS_SAND',
  [WATER]: 'TILE_CLASS_WATER',
  [SNOW]: 'TILE_CLASS_SNOW',
  [RIPPLES]: 'TILE_CLASS_RIPPLE_WATER',
  [SHORE]: 'TILE_CLASS_SPLASH_WATER',
  [EARTH]: 'TILE_CLASS_PUDDLE',
  [ICE]: 'TILE_CLASS_ICE',
  [LEAVES]: 'TILE_CLASS_FALLEN_LEAVES',
}
/** The row of the zone at `at` in the set's order: one of its own, spread over the table. */
const bgOf = (at: number) => (at * 11 + 13) % ROWS

/** The invented mixes by zone: the terrain of the zone's own backdrop, the terrains that show it on
 * their own ground, and those whose ground turns with the season. Where `ring` stands, the earth
 * shows the snow's ground. The set's mixes are these and no other. */
interface ZoneMixes {
  home: number
  on: number[]
  turning?: number[]
  ring?: true
}
/** The grounds that every zone has, those that a cave and a gym have, and those of a route. */
const COMMON = [RIPPLES, EARTH, ICE, LEAVES]
const NO_SNOW = [GRASS, SAND, WATER, ...COMMON]
const ALL = [...NO_SNOW, SNOW]
const MIXES: Readonly<Record<string, ZoneMixes>> = {
  route_19: { home: PATH, on: ALL, turning: ALL, ring: true },
  castelia_city: { home: PATH, on: ALL, ring: true },
  aspertia_city: { home: GRASS, on: ALL, turning: ALL, ring: true },
  lostlorn_forest: { home: PATH, on: ALL, turning: [EARTH] },
  clay_tunnel: { home: PATH, on: NO_SNOW },
  giant_chasm: { home: PATH, on: ALL, turning: [SNOW], ring: true },
  undella_bay: { home: PATH, on: [GRASS, SHORE, ...COMMON], turning: [EARTH] },
  desert_resort: { home: PATH, on: NO_SNOW },
  castelia_city_gym: { home: PATH, on: NO_SNOW },
  mistralton_cave: { home: PATH, on: NO_SNOW },
}
/** The backdrops that the rows name, the film sets behind them, and the grounds: so many that no
 * two rows whose specs swap a backdrop share a ground, and that the last row shows the gym's floor
 * at none of its last terrains, from where a late season reads on into the film sets. */
const NAMED = ROWS * TERRAINS
const FILMS = 13
const BACKDROPS = NAMED + FILMS
const GROUNDS = 44
/** The variants of the invented lists, and those that a film set has: its looks. */
const VARIANTS = 12
const LOOKS = [0, 2, 3, 4, 5]
/** The rows from which the towers show their colours, and how many rows share one. */
const TOWER_ROWS = 3
const SHARED = 12

/** Row r's backdrop at terrain t: one of its own, or the towers' colour, which the first rows lack. */
const backdrop = (r: number, t: number) => {
  if (!TOWERS.includes(t)) return r * TERRAINS + t
  return r < TOWER_ROWS ? BACKDROPS : Math.floor((r - TOWER_ROWS) / SHARED) + t * TERRAINS
}

/** The ground of the gym's row on a path. */
const GYM = Object.keys(ZONE_FILES).indexOf('castelia_city_gym')
const FLOOR = (bgOf(GYM) + PATH) % GROUNDS

/** The mixes by their zone's row. */
const MIX_ROWS = new Map(
  Object.entries(MIXES).map(([zone, mix]) => [bgOf(Object.keys(ZONE_FILES).indexOf(zone)), mix]),
)
/** The grounds that turn with the season, as row and terrain: each one of its own, behind the
 * others. */
const TURNING = [...MIX_ROWS].flatMap(([r, { turning = [] }]) =>
  turning.map((t) => `${String(r)} ${String(t)}`),
)
/** Row r's backdrop at terrain t, which a mix takes from its zone's own terrain. */
const fieldAt = (r: number, t: number) => {
  const mix = MIX_ROWS.get(r)
  return backdrop(r, mix?.on.includes(t) === true ? mix.home : t)
}
/** Row r's ground at terrain t: one that repeats, or one that turns with the season. */
const stageAt = (r: number, t: number) => {
  const from = t === EARTH && MIX_ROWS.get(r)?.ring === true ? SNOW : t
  const turns = TURNING.indexOf(`${String(r)} ${String(from)}`)
  return turns < 0 ? (r + from) % GROUNDS : GROUNDS + turns
}

/** Row r of the background table. Behind its lists it holds more bytes, which a terrain past the
 * lists reads: the film sets as backdrops, and one list further the gym's floor as their ground. */
const row = (r: number) => ({
  light: r % 3 !== 0,
  seasonal: r % 4 === 1 || MIX_ROWS.get(r)?.turning !== undefined,
  fields: Array.from({ length: TERRAINS }, (_, t) => fieldAt(r, t)),
  stages: Array.from({ length: TERRAINS }, (_, t) => stageAt(r, t)),
  kite: Array.from({ length: FILMS + TERRAINS }, (_, k) => (k < FILMS ? NAMED + k : FLOOR)),
})

/** The invented resources of a backdrop or a ground: a model, and an animation in one of two lists,
 * each in the variants that `has` names. */
const resources = (id: number, has: readonly number[]) => {
  const numbers = (from: number) =>
    Array.from({ length: VARIANTS }, (_, v) => (has.includes(v) ? from + id * VARIANTS + v : null))
  return { models: numbers(0x4000), animations: [numbers(0x9000), numbers(-1).fill(null)] }
}
const backdrops = Array.from({ length: BACKDROPS }, (_, id) =>
  resources(id, id < NAMED ? [0] : LOOKS),
)
/** A ground holds two models to a variant, one to a side; one that turns has them in each. */
const EVERY = Array.from({ length: VARIANTS }, (_, v) => v)
const grounds = Array.from({ length: GROUNDS + TURNING.length }, (_, id) => ({
  edge_color: { red: id, green: 3, blue: 5 },
  ...resources(id, id < GROUNDS ? [0, 1] : EVERY),
}))

/** The zones the set reads a file of, and those it names for their light alone. */
const ZONES = [
  ...Object.keys(ZONE_FILES),
  'driftveil_city',
  'giant_chasm_6',
  'black_tower',
  'white_treehollow',
]

/** Each zone's invented background: a row of its own, spread over the table. */
const ZONE_BACKGROUNDS: Readonly<Record<string, number>> = Object.fromEntries(
  Object.keys(ZONE_FILES).map((zone, at) => [zone, bgOf(at)]),
)

/** The invented zone list: a zone outside the set first, then the set's in an order of their own
 * with other zones between. */
const ZONE_LIST = [
  'ZONE_KITE_HILL = 0x60',
  ...[...ZONES]
    .reverse()
    .flatMap((zone) => [`ZONE_${zone.toUpperCase()}`, `ZONE_${zone.toUpperCase()}_KIOSK`]),
].join('\n')

/** A tile class for each terrain that a tile gives; the path's stands not first. */
const TILES = Array.from({ length: TERRAINS }, (_, t) => t)
  .filter((t) => ![PATH, GRASS, ...TOWERS, ...UNNAMED].includes(t))
  .map((t) => `    { ${MIX_TILES[t] ?? `TILE_CLASS_KITE_${String(t)}`}, ${String(t)} },`)

/** The whole input: the tables, the terrain table, the seasons, the rooms' functions, the zone
 * list, and a file per zone with keys around its battle_bg. */
export const BACKGROUND_INPUT: BackgroundInput = {
  types: JSON.stringify({ types: Array.from({ length: ROWS }, (_, r) => row(r)) }),
  fields: JSON.stringify({ fields: backdrops }),
  stages: JSON.stringify({ stages: grounds }),
  tileTerrains: `static const u8 TILE_CLASS_BATTLE_TERRAINS[4][2] = {
${TILES.join('\n')}
    { TILE_CLASS_GRASS, ${String(GRASS)} },
    { TILE_CLASS_NORMAL, ${String(PATH)} },
};`,
  // Small enough to pick a variant of the lists, as the game's seasons do.
  seasons: 'enum { SEASON_SUMMER, SEASON_AUTUMN, SEASON_SPRING = 4, SEASON_WINTER };',
  tournament: `BtlSetup *WbtBattle_SetupBattle(WbtSystem *sys) {
    // The competition's own stage
    if (WbtSystem_GetKite(sys) == 4 && sys->rules.isWcs == TRUE) {
        setup->fieldSituation.env.bgType = 0x1c;
        setup->fieldSituation.env.terrain = ${String(TOURNAMENT)};
    } else {
        setup->fieldSituation.env.bgType = 0x1d;
        setup->fieldSituation.env.terrain = ${String(TOURNAMENT)};
        if (WbtSystem_GetRound(sys) == WBT_ROUND_FINAL) {
            setup->alternateFieldVariant = TRUE;
        }
    }
    return setup;
}`,
  dungeon: `BtlSetup *SetupInfinityDungeonBattle(GameSystem *gsys, u8 version, u32 bgType) {
    if (version == VERSION_BLACK2) {
        setup->fieldSituation.env.bgType = bgType;
        setup->fieldSituation.env.terrain = ${String(TOWERS[0])};
    } else {
        setup->fieldSituation.env.bgType = bgType;
        setup->fieldSituation.env.terrain = ${String(TOWERS[1])};
    }
    return setup;
}`,
  classBackgrounds: `static const TrClassBattleBG TR_CLASS_BATTLE_BG_OVERRIDES[] = {
    { TRAINER_CLASS_KITE_FLYER, 8 },
    { TRAINER_CLASS_TEAM_PLASMA_GHETSIS, 36 },
};`,
  zoneList: `# An invented list of zones\n${ZONE_LIST}\n`,
  zones: Object.fromEntries(
    Object.entries(ZONE_BACKGROUNDS).map(([zone, bg]) => [
      zone,
      JSON.stringify({ map_type: 3, battle_bg: bg, weather: 1 }),
    ]),
  ),
}
