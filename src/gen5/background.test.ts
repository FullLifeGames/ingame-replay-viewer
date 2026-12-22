import { describe, expect, it } from 'vitest'

import { BACKGROUNDS, backgroundValues, isFilmSet, isMix, mixGround, PLACES } from './background'
import { ENTRY } from './direct-entry.fixtures'

// Scene: the gate of #144 saw eight backgrounds and asked for every one of the game (#161), the film
// sets of Pokéstar Studios among them.
describe('BACKGROUNDS', () => {
  it('holds every look of every place, each once, and the eight of #144 under their names', () => {
    expect(BACKGROUNDS).toEqual(PLACES.flat())
    expect(new Set(BACKGROUNDS).size).toBe(BACKGROUNDS.length)
    expect(PLACES).toHaveLength(32)
    expect(BACKGROUNDS).toHaveLength(179)
    expect(BACKGROUNDS).toEqual(
      expect.arrayContaining([
        'route_19',
        'castelia_city',
        'lostlorn_forest',
        'clay_tunnel',
        'giant_chasm',
        'undella_bay',
        'desert_resort',
        'pokemon_league_9',
      ]),
    )
  })
})

// Scene: a place on another of the game's grounds under the Pokémon, which the user chose on
// 04.12.2026 (#179).
describe('the mixes', () => {
  /** The background a mix stands on: its name without the ground, and without a season after a
   * base in spring. */
  const baseOf = (name: string, ground: string) => {
    const base = name.slice(0, -ground.length - 1)
    return BACKGROUNDS.includes(base as never) ? base : base.replace(/_(summer|autumn|winter)$/, '')
  }

  it("each stand in their base's place, after the place's own looks", () => {
    const mixes = BACKGROUNDS.filter((name) => mixGround(name) !== undefined)
    expect(mixes).toHaveLength(98)
    for (const looks of PLACES as readonly (readonly string[])[]) {
      const first = looks.findIndex((name) => mixGround(name) !== undefined)
      const own = first < 0 ? looks : looks.slice(0, first)
      for (const mix of looks.slice(own.length)) {
        expect(mixGround(mix), mix).toBeDefined()
        expect(own, mix).toContain(baseOf(mix, mixGround(mix) ?? ''))
      }
    }
  })

  it('go by the ground their name ends in', () => {
    expect(mixGround('giant_chasm_winter_snow')).toBe('snow')
    expect(mixGround('route_19_summer_water')).toBe('water')
    expect(mixGround('castelia_city_gym_sand')).toBe('sand')
    expect(mixGround('undella_bay_grass')).toBe('grass')
    expect(mixGround('route_19_summer_ripples')).toBe('ripples')
    expect(mixGround('undella_bay_shore')).toBe('shore')
    expect(mixGround('lostlorn_forest_winter_earth')).toBe('earth')
    expect(mixGround('castelia_city_gym_ice')).toBe('ice')
    expect(mixGround('aspertia_city_autumn_leaves')).toBe('leaves')
    expect(mixGround('route_19_winter')).toBeUndefined()
    expect(mixGround('studio_5_1')).toBeUndefined()
    expect(mixGround('grassland')).toBeUndefined()
    expect(isMix('lostlorn_forest_water')).toBe(true)
    expect(isMix('lostlorn_forest')).toBe(false)
  })

  it('leave the film sets as they were', () => {
    expect(BACKGROUNDS.filter(isFilmSet)).toHaveLength(46)
    expect(isFilmSet('studio_11_1')).toBe(true)
    expect(isFilmSet('castelia_city_gym_sand')).toBe(false)
  })
})

// Scene: a numbers file made before a background joined the set.
describe('backgroundValues', () => {
  it('gives the record and throws by name on a background the numbers lack', () => {
    expect(backgroundValues(ENTRY.backgrounds, 'castelia_city')).toEqual(
      ENTRY.backgrounds.castelia_city,
    )
    expect(() => backgroundValues(ENTRY.backgrounds, 'kite_hill')).toThrow(
      'the numbers list no background kite_hill',
    )
  })
})
