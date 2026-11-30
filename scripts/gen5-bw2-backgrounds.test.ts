import { describe, expect, it } from 'vitest'

import { BACKGROUND_ZONES } from '../src/gen5/background'
import { BACKGROUND_SOURCES, backgroundNumbers, ZONE_FILES } from './gen5-bw2-backgrounds'
import { BACKGROUND_INPUT as INPUT } from './gen5-bw2-backgrounds.fixtures'
import { listConstants } from './gen5-bw2-trainer'

// Every input here is invented; the reader's texts are in gen5-bw2-backgrounds.fixtures.ts.

/** The input with one zone's file replaced, or dropped for undefined. */
function withZone(zone: string, text: string | undefined) {
  const zones = Object.fromEntries(Object.entries(INPUT.zones).filter(([name]) => name !== zone))
  return { ...INPUT, zones: text === undefined ? zones : { ...zones, [zone]: text } }
}

/** The fixture's own `battle_bg` of `zone`. */
const battleBg = (zone: string) =>
  (JSON.parse(INPUT.zones[zone] ?? '{}') as { battle_bg: number }).battle_bg

/** The rows of the fixture's background table. */
const rows = () =>
  (JSON.parse(INPUT.types) as { types: { fields: number[]; stages: number[] }[] }).types

// Scene: the generator reads the background, the path's terrain and the zone of each zone of the
// set from the files it names.
describe('backgroundNumbers', () => {
  it("gives each zone of the set its battle_bg, the path's terrain and its constant", () => {
    const terrain = Number(/\{ TILE_CLASS_NORMAL, (\d+) \}/.exec(INPUT.tileTerrains)?.[1])
    const zones = listConstants(INPUT.zoneList)
    const expected = Object.fromEntries(
      BACKGROUND_ZONES.map((zone) => [
        zone,
        { bgType: battleBg(zone), terrain, zoneId: zones[`ZONE_${zone.toUpperCase()}`] },
      ]),
    )
    expect(backgroundNumbers(INPUT)).toEqual(expected)
    expect(Object.keys(backgroundNumbers(INPUT))).toEqual(BACKGROUND_ZONES)
  })

  it("names each zone's file and the tables' files", () => {
    expect(ZONE_FILES.desert_resort).toBe('res/field/zones/desert_resort.json')
    expect(Object.keys(ZONE_FILES)).toEqual(BACKGROUND_ZONES)
    expect(BACKGROUND_SOURCES.tileTerrains).toBe('src/field/map/map_attr.c')
  })
})

// Scenes: a zone or a background that the tables lack stops the generator by name.
describe('backgroundNumbers on tables that lack a zone or a background', () => {
  it('throws on a zone file missing from the input', () => {
    expect(() => backgroundNumbers(withZone('clay_tunnel', undefined))).toThrow(
      'the input holds no zone file of clay_tunnel',
    )
  })

  it('throws by file name on a zone file or a table that is no JSON', () => {
    expect(() => backgroundNumbers(withZone('clay_tunnel', '{'))).toThrow(
      `${ZONE_FILES.clay_tunnel ?? ''} is no JSON`,
    )
    expect(() => backgroundNumbers({ ...INPUT, types: '[' })).toThrow(
      `${BACKGROUND_SOURCES.types} is no JSON`,
    )
  })

  it('throws on a zone file without battle_bg', () => {
    const input = withZone('undella_bay', JSON.stringify({ map_type: 3, weather: 1 }))
    expect(() => backgroundNumbers(input)).toThrow('the zone undella_bay names no battle_bg')
  })

  it("throws on a battle_bg past the background table's rows", () => {
    const input = withZone('giant_chasm', JSON.stringify({ battle_bg: rows().length }))
    expect(() => backgroundNumbers(input)).toThrow(
      "giant_chasm's battle_bg has no row in the background table",
    )
  })

  it('throws on a backdrop or a ground past the lists at the terrain', () => {
    const short = (key: 'fields' | 'stages') =>
      JSON.stringify({ [key]: (JSON.parse(INPUT[key]) as Record<string, []>)[key]?.slice(0, 1) })
    expect(() => backgroundNumbers({ ...INPUT, fields: short('fields') })).toThrow(
      /background shows no backdrop at the terrain/,
    )
    expect(() => backgroundNumbers({ ...INPUT, stages: short('stages') })).toThrow(
      /background shows no ground at the terrain/,
    )
  })

  it('throws on two zones of the set that show one backdrop', () => {
    const input = withZone('desert_resort', JSON.stringify({ battle_bg: battleBg('route_19') }))
    expect(() => backgroundNumbers(input)).toThrow('route_19 and desert_resort show one backdrop')
  })

  it('throws on a terrain table without TILE_CLASS_NORMAL', () => {
    const tileTerrains = INPUT.tileTerrains.replace('TILE_CLASS_NORMAL', 'TILE_CLASS_KITE')
    expect(() => backgroundNumbers({ ...INPUT, tileTerrains })).toThrow(
      'TILE_CLASS_BATTLE_TERRAINS gives TILE_CLASS_NORMAL no terrain',
    )
  })

  it('throws on a zone list without a zone of the set', () => {
    const zoneList = INPUT.zoneList.replace('ZONE_CASTELIA_CITY\n', '')
    expect(() => backgroundNumbers({ ...INPUT, zoneList })).toThrow(
      'the zone list has no ZONE_CASTELIA_CITY',
    )
  })
})
