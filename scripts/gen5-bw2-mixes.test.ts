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

// Scene: a hill on the snow's tile and on the puddle's shows one ground, a ring of grass around bare
// earth (#204). The frames ruled the snow's word out; the earth's word is right.
describe('mixesOf', () => {
  const GROUNDS: Readonly<Record<string, string>> = {
    TILE_CLASS_NORMAL: 'path',
    TILE_CLASS_SNOW: 'ring',
    TILE_CLASS_PUDDLE: 'ring',
  }
  const hill: MixTables = {
    bases: [
      ['kite_hill', { zone: 'kite_hill', tile: 'TILE_CLASS_NORMAL', season: 'SEASON_SPRING' }],
    ],
    seasonal: () => false,
    terrain: (tile) => Object.keys(GROUNDS).indexOf(tile),
    shows: ({ tile }) => {
      const ground = GROUNDS[tile]
      return ground === undefined ? undefined : { backdrop: 'hill', look: `hill on ${ground}` }
    },
    looks: new Map([['hill on path', 'kite_hill']]),
  }

  it('lets a later ground take the look of a mix that is left out', () => {
    const verdicts = mixesOf(hill, { kite_hill_snow: 'no snow' })
    expect(verdicts.get('kite_hill_snow')).toEqual({ mix: true })
    expect(verdicts.get('kite_hill_earth')).toEqual({ mix: true })
  })

  it('gives the look to the first ground where no mix is left out', () => {
    const verdicts = mixesOf(hill, {})
    expect(verdicts.get('kite_hill_snow')).toEqual({ mix: true })
    expect(verdicts.get('kite_hill_earth')).toEqual({ reason: 'it looks like kite_hill_snow' })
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
