// The invented texts that the backgrounds' spec hands to the reader (#144): every number is made
// up for it, and none is copied from pokebw2. The zones and files carry pokebw2's names; the
// background table, the terrain table and the zone list hold rows of their own, in an order of
// their own. scripts/gen5-fixtures-real.test.ts holds that what the reader computes from them
// shows no number of build/gen5/bw2.json under the same name.
import { BACKGROUND_ZONES } from '../src/gen5/background.ts'
import type { BackgroundInput } from './gen5-bw2-backgrounds.ts'

/** The rows of the invented background table, and the terrains each row lists. */
const ROWS = 48
const TERRAINS = 13
/** The invented terrain of a path. */
const PATH_TERRAIN = 9
/** The backdrops and grounds the invented lists hold. */
const BACKDROPS = ROWS * 2 + TERRAINS
const GROUNDS = 17

/** Row r shows backdrop 2r + t at terrain t, so no two rows share one, and a ground that repeats. */
const row = (r: number) => ({
  light: r % 3 !== 0,
  seasonal: r % 5 === 0,
  fields: Array.from({ length: TERRAINS }, (_, t) => r * 2 + t),
  stages: Array.from({ length: TERRAINS }, (_, t) => (r + t) % GROUNDS),
})

const list = (key: string, length: number) =>
  JSON.stringify({ [key]: Array.from({ length }, () => ({ models: [] })) })

/** Each zone's invented background: a row of its own, spread over the table. */
const ZONE_BACKGROUNDS: Readonly<Record<string, number>> = Object.fromEntries(
  BACKGROUND_ZONES.map((zone, at) => [zone, (at * 11 + 5) % ROWS]),
)

/** The invented zone list: a zone outside the set first, then the set's in an order of their own
 * with other zones between. */
const ZONE_LIST = [
  'ZONE_KITE_HILL = 0x60',
  ...[...BACKGROUND_ZONES]
    .reverse()
    .flatMap((zone) => [`ZONE_${zone.toUpperCase()}`, `ZONE_${zone.toUpperCase()}_GATE`]),
].join('\n')

/** The whole input: the tables, the terrain table with TILE_CLASS_NORMAL not first, the zone
 * list, and a file per zone with keys around its battle_bg. */
export const BACKGROUND_INPUT: BackgroundInput = {
  types: JSON.stringify({ types: Array.from({ length: ROWS }, (_, r) => row(r)) }),
  fields: list('fields', BACKDROPS),
  stages: list('stages', GROUNDS),
  tileTerrains: `static const u8 TILE_CLASS_BATTLE_TERRAINS[4][2] = {
    { TILE_CLASS_SAND, 2 },
    { TILE_CLASS_GRASS, 11 },
    { TILE_CLASS_NORMAL, ${String(PATH_TERRAIN)} },
    { TILE_CLASS_PUDDLE, 1 },
};`,
  zoneList: `# An invented list of zones\n${ZONE_LIST}\n`,
  zones: Object.fromEntries(
    Object.entries(ZONE_BACKGROUNDS).map(([zone, bg]) => [
      zone,
      JSON.stringify({ map_type: 3, battle_bg: bg, weather: 1 }),
    ]),
  ),
}
