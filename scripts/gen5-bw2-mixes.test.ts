import { describe, expect, it } from 'vitest'

import { checkMixes, mixSource } from './gen5-bw2-mixes'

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
