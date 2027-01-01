import { describe, expect, it } from 'vitest'
import { BACKGROUNDS, PLACES, type BackgroundName } from '../../gen5/background.ts'
import { AS_GIVEN, lookWord, PLACE_WORDS, SCENERY_GROUPS } from './scenery-words.ts'

const firsts = PLACES.map(([first]) => first)

describe('the words of the sceneries', () => {
  it('give every background a group, a place and a look', () => {
    expect(Object.keys(PLACE_WORDS).sort()).toStrictEqual([...firsts].sort())
    for (const { group, word } of Object.values(PLACE_WORDS)) {
      expect(SCENERY_GROUPS).toContain(group)
      expect(word).not.toBe('')
    }
    for (const name of BACKGROUNDS) expect(lookWord(name), name).toMatch(/^[A-Z]/)
  })

  it('name no two looks of a place alike', () => {
    for (const looks of PLACES) {
      const words = looks.map(lookWord)
      expect(new Set(words).size, looks[0]).toBe(words.length)
    }
  })

  it('name no two places alike, and none as the first row', () => {
    const words = Object.values(PLACE_WORDS).map(({ word }) => word)
    expect(new Set([...words, AS_GIVEN]).size).toBe(words.length + 1)
  })

  it('keep the order of the groups', () => {
    expect(SCENERY_GROUPS).toStrictEqual(['League', 'Arenas', 'Outdoors and caves', 'Film sets'])
  })

  it.each<[BackgroundName, string]>([
    ['route_19', 'Spring'],
    ['route_19_autumn_water', 'Autumn, on water'],
    ['castelia_city', 'Spring'],
    ['aspertia_city_summer', 'Summer'],
    ['castelia_city_sand', 'Spring, on sand'],
    ['aspertia_city_winter_snow', 'Winter, on snow'],
    ['giant_chasm', 'Usual ground'],
    ['giant_chasm_winter_snow', 'Winter, on snow'],
    ['lostlorn_forest_sand', 'On sand'],
    ['undella_bay_ripples', 'On a pond'],
    ['undella_bay_shore', 'On the shore'],
    ['desert_resort_ice', 'On ice'],
    ['clay_tunnel_earth', 'On bare earth'],
    ['mistralton_cave_leaves', 'On leaves'],
    ['tournament_final', 'Final'],
    ['black_tower_3', 'Yellow light'],
    ['white_treehollow_3', 'Orange lights'],
    ['studio_7_3', 'Night, wrecked in red fog'],
  ])('name the look of %s', (name, word) => {
    expect(lookWord(name)).toBe(word)
  })
})
