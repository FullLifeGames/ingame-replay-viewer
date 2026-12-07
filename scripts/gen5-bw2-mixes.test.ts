import { describe, expect, it } from 'vitest'

import { checkMixes, mixesOf, mixSource, type MixTables } from './gen5-bw2-mixes'

// Every input here is invented; the walk over the fixtures' tables is in
// gen5-bw2-backgrounds.test.ts.

const SOURCES = {
  route_19: { zone: 'route_19', tile: 'TILE_CLASS_NORMAL', season: 'SEASON_SPRING' },
  route_19_summer: { zone: 'route_19', tile: 'TILE_CLASS_GRASS', season: 'SEASON_SUMMER' },
} as const
const sourceOf = (name: string) => SOURCES[name as keyof typeof SOURCES]

// Scene: a mix takes its base's place and season on another of the game's grounds.
describe('mixSource', () => {
  it("gives a mix its base's zone and season and its ground's tile class", () => {
    expect(mixSource('route_19_sand', sourceOf)).toEqual({
      ...SOURCES.route_19,
      tile: 'TILE_CLASS_SAND',
    })
    const summer = { ...SOURCES.route_19_summer, tile: 'TILE_CLASS_SNOW' }
    expect(mixSource('route_19_summer_snow', sourceOf)).toEqual(summer)
  })

  it('takes a season of its own after a base in spring', () => {
    const autumn = { ...SOURCES.route_19, tile: 'TILE_CLASS_WATER', season: 'SEASON_AUTUMN' }
    expect(mixSource('route_19_autumn_water', sourceOf)).toEqual(autumn)
  })

  it('throws by name on a mix without a base in the set', () => {
    expect(() => mixSource('kite_hill_sand', sourceOf)).toThrow(
      'the set holds no base of the mix kite_hill_sand',
    )
  })
})

// Scene: the frames of a mix show a fault, and it leaves the set by name with its reason.
describe('checkMixes', () => {
  const found = new Map([
    ['route_19_sand', { mix: true }],
    ['route_19_snow', { mix: true }],
    ['route_19_water', { reason: 'it shows another backdrop' }],
  ] as const)

  it('takes a mix the table makes when the set holds it or leaves it out', () => {
    expect(() => {
      checkMixes(['route_19_sand'], found, { route_19_snow: 'a hole' })
    }).not.toThrow()
  })

  it('throws by name on a mix that the set holds and leaves out', () => {
    const both = { route_19_sand: 'a hole', route_19_snow: 'a hole' }
    expect(() => {
      checkMixes(['route_19_sand'], found, both)
    }).toThrow('the set holds route_19_sand and leaves it out')
  })

  it('throws by name on a mix left out that the table does not make', () => {
    const gone = { route_19_snow: 'a hole', route_19_water: 'a hole' }
    expect(() => {
      checkMixes(['route_19_sand'], found, gone)
    }).toThrow('the table makes no mix route_19_water, which the set leaves out')
  })

  it('throws by name on a mix of the set that no base reaches', () => {
    expect(() => {
      checkMixes(['route_19_sand', 'route_19_spring_sand'], found, { route_19_snow: 'a hole' })
    }).toThrow('the table makes no mix route_19_spring_sand: no background of the set is its base')
  })
})

// Scene: a mix the set leaves out looks like a later one, which the set may still hold.
describe('mixesOf', () => {
  const tiles = ['TILE_CLASS_NORMAL', 'TILE_CLASS_GRASS', 'TILE_CLASS_SAND', 'TILE_CLASS_WATER']
  const spring = { tile: 'TILE_CLASS_NORMAL', season: 'SEASON_SPRING' } as const
  /** Invented tables where every source shows its zone's backdrop in a look of its own, but the
   * cave's water and the forest's mix on `ground`, which look alike. */
  const tables = (ground: string): MixTables => ({
    bases: [
      ['lostlorn_forest', { zone: 'lostlorn_forest', ...spring }],
      ['mistralton_cave', { zone: 'mistralton_cave', ...spring }],
    ],
    seasonal: () => false,
    terrain: (tile) => tiles.indexOf(tile),
    shows: ({ zone, tile }) => {
      const twin = zone === 'mistralton_cave' ? 'TILE_CLASS_WATER' : ground
      return { backdrop: zone, look: tile === twin ? 'twin' : `${zone} ${tile}` }
    },
    looks: new Map([['lostlorn_forest TILE_CLASS_NORMAL', 'lostlorn_forest']]),
  })

  it('counts no look of a mix the set leaves out as seen', () => {
    const verdicts = mixesOf(tables('TILE_CLASS_SNOW'), { lostlorn_forest_snow: 'a hole' })
    expect(verdicts.get('lostlorn_forest_snow')).toEqual({ mix: true })
    expect(verdicts.get('mistralton_cave_water')).toEqual({ mix: true })
  })

  it('names the mix of the set that a later one looks like', () => {
    const verdicts = mixesOf(tables('TILE_CLASS_SAND'), { lostlorn_forest_snow: 'a hole' })
    expect(verdicts.get('mistralton_cave_water')).toEqual({
      reason: 'it looks like lostlorn_forest_sand',
    })
  })
})
