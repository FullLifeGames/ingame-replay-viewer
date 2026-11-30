// The battle backgrounds of Black 2 (#144), from pokebw2 at its pin: for each zone of the set
// (src/gen5/background.ts), the background a battle there shows, the terrain of a trainer battle on
// a path, and the zone's constant, whose area light a lit background takes. A zone names its
// background as `battle_bg` (res/field/zones/<zone>.json), a row of the background table
// (types.json), whose `fields` and `stages` give the backdrop and the ground by terrain. The
// terrain of a path is TILE_CLASS_NORMAL's in TILE_CLASS_BATTLE_TERRAINS (map_attr.c). pokebw2
// names each zone file after its constant in generated/zones.txt. Part of build/gen5/bw2.json under
// `entry.backgrounds`; the errors name zones, files and tables and show no number of pokebw2.
import { BACKGROUND_ZONES } from '../src/gen5/background.ts'
import type { BackgroundNumbers } from '../src/gen5/bw2-numbers.ts'
import { closingBrace, literal } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { listConstants } from './gen5-bw2-trainer.ts'

/** The files the reader takes, by role, besides the zones' own files. */
export const BACKGROUND_SOURCES = {
  types: 'res/battle/backgrounds/types.json',
  fields: 'res/battle/backgrounds/fields.json',
  stages: 'res/battle/backgrounds/stages.json',
  tileTerrains: 'src/field/map/map_attr.c',
  zoneList: 'generated/zones.txt',
}

/** Each zone's file of the set, by the zone's name. */
export const ZONE_FILES: Readonly<Record<string, string>> = Object.fromEntries(
  BACKGROUND_ZONES.map((zone) => [zone, `res/field/zones/${zone}.json`]),
)

/** The texts of BACKGROUND_SOURCES by role, and each zone's file by the zone's name. */
export type BackgroundInput = Record<keyof typeof BACKGROUND_SOURCES, string> & {
  zones: Readonly<Record<string, string>>
}

/** A row of the background table: the backdrop (`fields`) and the ground (`stages`) by terrain. */
interface BackgroundRow {
  fields: unknown[]
  stages: unknown[]
}

/** The tile class of a path, where a trainer spots the player. */
const PATH_TILE = 'TILE_CLASS_NORMAL'
const TERRAIN_TABLE = 'TILE_CLASS_BATTLE_TERRAINS'

function parsed(text: string, file: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw bw2Error(`${file} is no JSON`)
  }
}

/** The list under `key` of the JSON file `file`. */
function listOf(text: string, file: string, key: string): unknown[] {
  const list = (parsed(text, file) as Record<string, unknown> | null)?.[key]
  if (!Array.isArray(list)) throw bw2Error(`${file} holds no list ${key}`)
  return list
}

/** The terrain beside TILE_CLASS_NORMAL in the body of TILE_CLASS_BATTLE_TERRAINS. */
function pathTerrain(source: string): number {
  const opener = new RegExp(`\\b${TERRAIN_TABLE}\\s*(?:\\[[^\\]]*\\]\\s*)*=\\s*\\{`).exec(source)
  const open = opener === null ? -1 : opener.index + opener[0].length - 1
  const body = open < 0 ? '' : source.slice(open + 1, closingBrace(source, open) - 1)
  const given = new RegExp(`\\{\\s*${PATH_TILE}\\s*,\\s*(\\w+)\\s*\\}`).exec(body)?.[1]
  const terrain = literal(given ?? '')
  if (terrain === undefined) throw bw2Error(`${TERRAIN_TABLE} gives ${PATH_TILE} no terrain`)
  return terrain
}

/** The zone's `battle_bg`. */
function battleBg(input: BackgroundInput, zone: string): number {
  const text = input.zones[zone]
  if (text === undefined) throw bw2Error(`the input holds no zone file of ${zone}`)
  const bg = (parsed(text, ZONE_FILES[zone] ?? zone) as Record<string, unknown> | null)?.battle_bg
  if (!Number.isInteger(bg)) throw bw2Error(`the zone ${zone} names no battle_bg`)
  return bg as number
}

/** True when `value` indexes a list of `length`. */
const inside = (value: unknown, length: number) =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < length

/** The zone's row, checked: it shows a backdrop and a ground at `terrain`. */
function rowOf(input: BackgroundInput, zone: string, terrain: number): BackgroundRow {
  const types = listOf(input.types, BACKGROUND_SOURCES.types, 'types') as BackgroundRow[]
  const bg = battleBg(input, zone)
  const row = types[bg]
  if (!Array.isArray(row?.fields) || !Array.isArray(row.stages)) {
    throw bw2Error(`${zone}'s battle_bg has no row in the background table`)
  }
  const backdrops = listOf(input.fields, BACKGROUND_SOURCES.fields, 'fields').length
  if (!inside(row.fields[terrain], backdrops)) {
    throw bw2Error(`${zone}'s background shows no backdrop at the terrain`)
  }
  const grounds = listOf(input.stages, BACKGROUND_SOURCES.stages, 'stages').length
  if (!inside(row.stages[terrain], grounds)) {
    throw bw2Error(`${zone}'s background shows no ground at the terrain`)
  }
  return row
}

/** Each zone of BACKGROUND_ZONES by name with its background's numbers, checked: each shows a
 * backdrop and a ground at the path's terrain, no two show one backdrop, and the zone list holds
 * each zone's constant. */
export function backgroundNumbers(input: BackgroundInput): Record<string, BackgroundNumbers> {
  const terrain = pathTerrain(input.tileTerrains)
  const zones = listConstants(input.zoneList)
  const backdrops = new Map<unknown, string>()
  return Object.fromEntries(
    BACKGROUND_ZONES.map((zone) => {
      const backdrop = rowOf(input, zone, terrain).fields[terrain]
      const other = backdrops.get(backdrop)
      if (other !== undefined) throw bw2Error(`${other} and ${zone} show one backdrop`)
      backdrops.set(backdrop, zone)
      const zoneId = zones[`ZONE_${zone.toUpperCase()}`]
      if (zoneId === undefined) throw bw2Error(`the zone list has no ZONE_${zone.toUpperCase()}`)
      return [zone, { bgType: battleBg(input, zone), terrain, zoneId }]
    }),
  )
}
