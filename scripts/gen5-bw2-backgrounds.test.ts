import { describe, expect, it } from 'vitest'

import { BACKGROUNDS } from '../src/gen5/background'
import { BACKGROUND_SOURCES, backgroundNumbers, ZONE_FILES } from './gen5-bw2-backgrounds'
import { BACKGROUND_INPUT as INPUT } from './gen5-bw2-backgrounds.fixtures'
import { enumAround } from './gen5-bw2-c'
import { listConstants } from './gen5-bw2-trainer'

// Every input here is invented; the reader's texts are in gen5-bw2-backgrounds.fixtures.ts. The
// battles whose own setup picks a background are in gen5-bw2-battle-rooms.test.ts.

/** The input with one zone's file replaced, or dropped for undefined. */
function withZone(zone: string, text: string | undefined) {
  const zones = Object.fromEntries(Object.entries(INPUT.zones).filter(([name]) => name !== zone))
  return { ...INPUT, zones: text === undefined ? zones : { ...zones, [zone]: text } }
}

/** The fixture's own `battle_bg` of `zone`. */
const battleBg = (zone: string) =>
  (JSON.parse(INPUT.zones[zone] ?? '{}') as { battle_bg: number }).battle_bg

interface Row {
  seasonal: boolean
  fields: number[]
  stages: number[]
}

/** The fixture's terrain of a tile class. */
const terrainOf = (tile: string) =>
  Number(new RegExp(`\\{ ${tile}, (\\d+) \\}`).exec(INPUT.tileTerrains)?.[1])

/** The input with the rows of the background table changed by `change`. */
function withRows(change: (rows: Row[]) => void) {
  const { types } = JSON.parse(INPUT.types) as { types: Row[] }
  change(types)
  return { ...INPUT, types: JSON.stringify({ types }) }
}

// Scene: the generator reads the numbers of each background of the set from the files it names.
describe('backgroundNumbers', () => {
  it("gives a zone's background its battle_bg, the path's terrain, its constant and spring", () => {
    const numbers = backgroundNumbers(INPUT)
    expect(numbers.lostlorn_forest).toEqual({
      bgType: battleBg('lostlorn_forest'),
      terrain: terrainOf('TILE_CLASS_NORMAL'),
      zoneId: listConstants(INPUT.zoneList).ZONE_LOSTLORN_FOREST,
      season: enumAround(INPUT.seasons, 'SEASON_SPRING').SEASON_SPRING,
      alternateFieldVariant: false,
    })
    expect(Object.keys(numbers)).toEqual(BACKGROUNDS)
  })

  // Scene: the grass turns with the season, the path does not (#161).
  it("gives a seasonal background its zone's battle_bg, its season and the grass", () => {
    const { aspertia_city_winter: winter, aspertia_city_summer: summer } = backgroundNumbers(INPUT)
    expect(winter).toEqual({
      bgType: battleBg('aspertia_city'),
      terrain: terrainOf('TILE_CLASS_GRASS'),
      zoneId: listConstants(INPUT.zoneList).ZONE_ASPERTIA_CITY,
      season: enumAround(INPUT.seasons, 'SEASON_WINTER').SEASON_WINTER,
      alternateFieldVariant: false,
    })
    const season = enumAround(INPUT.seasons, 'SEASON_SUMMER').SEASON_SUMMER
    expect(summer).toEqual({ ...winter, season })
  })

  it("names each zone's file once and the tables' files", () => {
    expect(ZONE_FILES.desert_resort).toBe('res/field/zones/desert_resort.json')
    expect(ZONE_FILES.aspertia_city).toBe('res/field/zones/aspertia_city.json')
    expect(ZONE_FILES).not.toHaveProperty('tournament')
    expect(BACKGROUND_SOURCES.tileTerrains).toBe('src/field/map/map_attr.c')
  })
})

// Scenes: a zone or a row that the tables lack stops the generator by name.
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
    const input = withZone('giant_chasm', JSON.stringify({ battle_bg: 99999 }))
    expect(() => backgroundNumbers(input)).toThrow('giant_chasm has no row in the background table')
  })

  it('throws on a backdrop or a ground past the lists at the terrain', () => {
    const past = (key: 'fields' | 'stages') =>
      withRows((rows) => {
        const row = rows[battleBg('giant_chasm')]
        if (row !== undefined) row[key][terrainOf('TILE_CLASS_NORMAL')] = 99999
      })
    expect(() => backgroundNumbers(past('fields'))).toThrow('giant_chasm shows no backdrop')
    expect(() => backgroundNumbers(past('stages'))).toThrow('giant_chasm shows no ground')
  })
})

describe('backgroundNumbers on tables that lack a constant or a season', () => {
  it('throws on a terrain table without a tile class of the set', () => {
    const tileTerrains = INPUT.tileTerrains.replace('TILE_CLASS_NORMAL', 'TILE_CLASS_LAMP')
    expect(() => backgroundNumbers({ ...INPUT, tileTerrains })).toThrow(
      'TILE_CLASS_BATTLE_TERRAINS has no TILE_CLASS_NORMAL',
    )
  })

  it('throws on a zone list without a zone of the set', () => {
    const zoneList = INPUT.zoneList.replace('ZONE_CASTELIA_CITY\n', '')
    expect(() => backgroundNumbers({ ...INPUT, zoneList })).toThrow(
      'the zone list has no ZONE_CASTELIA_CITY',
    )
  })

  it('throws on seasons without one of the set, and on a row whose season picks nothing', () => {
    const seasons = INPUT.seasons.replace('SEASON_AUTUMN', 'SEASON_MONSOON')
    expect(() => backgroundNumbers({ ...INPUT, seasons })).toThrow(
      "the seasons' enum has no SEASON_AUTUMN",
    )
    const still = withRows((rows) => {
      for (const row of rows) row.seasonal = false
    })
    expect(() => backgroundNumbers(still)).toThrow('route_19_summer has no seasons')
  })
})

/** Gives the cave's row the tunnel's backdrop on a path, wherever it showed its own: on the path and
 * under its mixes. */
function tunnelBackdrop(tunnel: Row, cave: Row, path: number) {
  const own = cave.fields[path]
  cave.fields = cave.fields.map((backdrop) =>
    backdrop === own ? (tunnel.fields[path] ?? 0) : backdrop,
  )
}

// Scenes: two backgrounds of the set that look the same, and two that share the backdrop alone.
describe('backgroundNumbers on two backgrounds with one backdrop', () => {
  const caveAsTunnel = (change: (tunnel: Row, cave: Row, path: number) => void) =>
    withRows((rows) => {
      const [tunnel, cave] = [rows[battleBg('clay_tunnel')], rows[battleBg('mistralton_cave')]]
      if (tunnel === undefined || cave === undefined) throw new Error('the fixture lacks a row')
      const path = terrainOf('TILE_CLASS_NORMAL')
      tunnelBackdrop(tunnel, cave, path)
      change(tunnel, cave, path)
    })

  it('throws by both names when the ground, the season and the variant are equal too', () => {
    const same = caveAsTunnel((tunnel, cave, path) => {
      cave.stages[path] = tunnel.stages[path] ?? 0
    })
    expect(() => backgroundNumbers(same)).toThrow('clay_tunnel and mistralton_cave look the same')
  })

  it('takes both on different grounds', () => {
    const apart = caveAsTunnel((tunnel, cave, path) => {
      cave.stages[path] = ((tunnel.stages[path] ?? 0) + 3) % 10
    })
    expect(backgroundNumbers(apart)).toEqual(backgroundNumbers(INPUT))
  })
})

// Scene: two backgrounds of the set show the same models under other numbers (#179).
describe('backgroundNumbers on two backgrounds that show the same models', () => {
  /** The input whose grounds end with a twin: `change` points rows at the twin's number and
   * gives the number of the ground the twin copies. */
  function withTwin(change: (rows: Row[], twin: number) => number) {
    const { stages } = JSON.parse(INPUT.stages) as { stages: unknown[] }
    const types = withRows((rows) => {
      stages.push(stages[change(rows, stages.length)])
    }).types
    return { ...INPUT, types, stages: JSON.stringify({ stages }) }
  }
  const path = terrainOf('TILE_CLASS_NORMAL')

  it("throws by both names when the cave shows the tunnel's ground through another number", () => {
    const same = withTwin((rows, twin) => {
      const [tunnel, cave] = [rows[battleBg('clay_tunnel')], rows[battleBg('mistralton_cave')]]
      if (tunnel === undefined || cave === undefined) throw new Error('the fixture lacks a row')
      tunnelBackdrop(tunnel, cave, path)
      cave.stages[path] = twin
      return tunnel.stages[path] ?? 0
    })
    expect(() => backgroundNumbers(same)).toThrow('clay_tunnel and mistralton_cave look the same')
  })

  // Scene: the bay on water shows the bay itself, on a ground of another number.
  it('finds no mix where the ground shows the same models as the place', () => {
    const water = withTwin((rows, twin) => {
      const bay = rows[battleBg('undella_bay')]
      if (bay === undefined) throw new Error('the fixture lacks a row')
      bay.fields[terrainOf('TILE_CLASS_WATER')] = bay.fields[path] ?? 0
      bay.stages[terrainOf('TILE_CLASS_WATER')] = twin
      return bay.stages[path] ?? 0
    })
    expect(backgroundNumbers(water)).toEqual(backgroundNumbers(INPUT))
  })
})

// Scene: the user chose the game's own mixes of a place with grass, sand, water and snow
// (04.12.2026); the game's other five grounds followed (#204).
describe('backgroundNumbers on the mixes', () => {
  it("gives a mix the zone, season and variant of its base on its ground's terrain", () => {
    const numbers = backgroundNumbers(INPUT)
    const [sand, snow] = [terrainOf('TILE_CLASS_SAND'), terrainOf('TILE_CLASS_SNOW')]
    expect(numbers.route_19_sand).toEqual({ ...numbers.route_19, terrain: sand })
    const winter = numbers.aspertia_city_winter
    expect(numbers.aspertia_city_winter_snow).toEqual({ ...winter, terrain: snow })
    const winterOf = enumAround(INPUT.seasons, 'SEASON_WINTER').SEASON_WINTER
    const chasm = { ...numbers.giant_chasm, terrain: snow, season: winterOf }
    expect(numbers.giant_chasm_winter_snow).toEqual(chasm)
  })

  // Scene: the five grounds of #204, each under the game's own tile class.
  it.each([
    ['route_19_ripples', 'route_19', 'TILE_CLASS_RIPPLE_WATER'],
    ['undella_bay_shore', 'undella_bay', 'TILE_CLASS_SPLASH_WATER'],
    ['route_19_earth', 'route_19', 'TILE_CLASS_PUDDLE'],
    ['route_19_ice', 'route_19', 'TILE_CLASS_ICE'],
    ['aspertia_city_winter_leaves', 'aspertia_city_winter', 'TILE_CLASS_FALLEN_LEAVES'],
  ])('gives %s the numbers of %s on its own terrain', (mix, base, tile) => {
    const numbers = backgroundNumbers(INPUT)
    expect(terrainOf(tile)).not.toBeNaN()
    expect(numbers[mix]).toEqual({ ...numbers[base], terrain: terrainOf(tile) })
  })
})

// Scene: the pin moves, and the table makes one mix more or one less than the set holds.
describe('backgroundNumbers on a table whose mixes differ from the set', () => {
  /** The input with the tunnel's row changed at the terrain of `tile`. */
  const tunnelAt = (tile: string, change: (row: Row, at: number, path: number) => void) =>
    withRows((rows) => {
      const tunnel = rows[battleBg('clay_tunnel')]
      if (tunnel === undefined) throw new Error('the fixture lacks a row')
      change(tunnel, terrainOf(tile), terrainOf('TILE_CLASS_NORMAL'))
    })

  it('throws by name on a mix that the set neither holds nor leaves out', () => {
    const snowy = tunnelAt('TILE_CLASS_SNOW', (row, at, path) => {
      row.fields[at] = row.fields[path] ?? 0
    })
    expect(() => backgroundNumbers(snowy)).toThrow(
      'the table makes the mix clay_tunnel_snow, which the set neither holds nor leaves out',
    )
  })

  it('throws by name and reason on a mix of the set that the table does not make', () => {
    const other = tunnelAt('TILE_CLASS_SAND', (row, at) => {
      row.fields[at] = (row.fields[at] ?? 0) + 1
    })
    expect(() => backgroundNumbers(other)).toThrow(
      'the table makes no mix clay_tunnel_sand: it shows another backdrop',
    )
    const bare = tunnelAt('TILE_CLASS_FALLEN_LEAVES', (row, at) => {
      row.fields[at] = (row.fields[at] ?? 0) + 1
    })
    expect(() => backgroundNumbers(bare)).toThrow(
      'the table makes no mix clay_tunnel_leaves: it shows another backdrop',
    )
    const own = tunnelAt('TILE_CLASS_SAND', (row, at, path) => {
      row.stages[at] = row.stages[path] ?? 0
    })
    expect(() => backgroundNumbers(own)).toThrow('clay_tunnel and clay_tunnel_sand look the same')
  })
})
