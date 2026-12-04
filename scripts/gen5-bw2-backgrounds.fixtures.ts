// The invented texts that the backgrounds' spec hands to the reader (#144, #161): every number is
// made up for it, and none is copied from pokebw2. The zones, files, functions and constants carry
// pokebw2's names; the background table, the terrain table, the seasons, the rooms' functions and
// the zone list hold numbers and an order of their own. scripts/gen5-fixtures-real.test.ts holds
// that what the reader computes from them shows no number of build/gen5/bw2.json under the same
// name.
import { type BackgroundInput, ZONE_FILES } from './gen5-bw2-backgrounds.ts'

/** The rows of the invented background table, and the terrains each row lists. */
const ROWS = 48
const TERRAINS = 13
/** The invented terrains: a path's, the grass, the tournament's, the two towers' and the two that
 * nothing names. */
const PATH = 9
const GRASS = 11
const TOURNAMENT = 2
const TOWERS = [3, 7]
const UNNAMED = [5, 12]
/** The backdrops and grounds the invented lists hold. */
const BACKDROPS = ROWS * TERRAINS
const GROUNDS = 17
/** The rows from which the towers show their colours, and how many rows share one. */
const TOWER_ROWS = 3
const SHARED = 12

/** Row r's backdrop at terrain t: one of its own, or the towers' colour, which the first rows lack. */
const backdrop = (r: number, t: number) => {
  if (!TOWERS.includes(t)) return r * TERRAINS + t
  return r < TOWER_ROWS ? BACKDROPS : Math.floor((r - TOWER_ROWS) / SHARED) + t * TERRAINS
}

/** Row r of the background table: its grounds repeat. */
const row = (r: number) => ({
  light: r % 3 !== 0,
  seasonal: r % 4 === 1,
  fields: Array.from({ length: TERRAINS }, (_, t) => backdrop(r, t)),
  stages: Array.from({ length: TERRAINS }, (_, t) => (r + t) % GROUNDS),
})

const list = (key: string, length: number) =>
  JSON.stringify({ [key]: Array.from({ length }, () => ({ models: [] })) })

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
  Object.keys(ZONE_FILES).map((zone, at) => [zone, (at * 11 + 13) % ROWS]),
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
  .map((t) => `    { TILE_CLASS_KITE_${String(t)}, ${String(t)} },`)

/** The whole input: the tables, the terrain table, the seasons, the rooms' functions, the zone
 * list, and a file per zone with keys around its battle_bg. */
export const BACKGROUND_INPUT: BackgroundInput = {
  types: JSON.stringify({ types: Array.from({ length: ROWS }, (_, r) => row(r)) }),
  fields: list('fields', BACKDROPS),
  stages: list('stages', GROUNDS),
  tileTerrains: `static const u8 TILE_CLASS_BATTLE_TERRAINS[4][2] = {
${TILES.join('\n')}
    { TILE_CLASS_GRASS, ${String(GRASS)} },
    { TILE_CLASS_NORMAL, ${String(PATH)} },
};`,
  seasons: 'enum { SEASON_WINTER = 21, SEASON_SPRING, SEASON_AUTUMN = 31, SEASON_SUMMER };',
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
