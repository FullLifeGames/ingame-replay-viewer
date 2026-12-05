import { describe, expect, it } from 'vitest'

import { crc32 } from '../patch/crc32'
import { BACKGROUNDS, backgroundOf, backgroundValues, PLACES } from './background'
import { ENTRY } from './direct-entry.fixtures'

const utf8 = (text: string) => new TextEncoder().encode(text)

/** The backgrounds of `count` invented IDs. */
const played = (count: number) =>
  Array.from({ length: count }, (_, n) => backgroundOf(`gen5ou-${String(n + 1)}`))

describe('backgroundOf', () => {
  // Scene: a replay opens twice, on the page and in the run script.
  it('gives one replay the same background every time: its CRC-32 picks the place, then the look', () => {
    const id = 'gen5ou-2718717830'
    expect(backgroundOf(id)).toBe(backgroundOf(id))
    const crc = crc32(utf8(id))
    const looks = PLACES[crc % PLACES.length] ?? []
    expect(backgroundOf(id)).toBe(looks[Math.floor(crc / PLACES.length) % looks.length])
  })

  // Scene: the order of the places is part of the rule; our CRC over our test replays' IDs.
  it('counts the places in their order', () => {
    expect(backgroundOf('gen5ou-2718717830')).toBe('studio_11_1')
    expect(backgroundOf('smogtours-gen5ou-862240')).toBe('castelia_city_gym')
    expect(backgroundOf('gen2ou-2718267553')).toBe('ghetsis')
  })

  // Scene: a walk over invented IDs reaches every background of the set.
  it('reaches every background of the set over three thousand invented IDs', () => {
    expect(new Set(played(3000))).toEqual(new Set(BACKGROUNDS))
  })

  // Scene: ten replays in a row. The film sets hold more than half of all looks; a flat list would
  // play more than half of all replays in a film.
  it('gives every place the same share of the replays, however many looks it has', () => {
    const backgrounds = played(7000)
    const share = backgrounds.length / PLACES.length
    for (const looks of PLACES) {
      const here = backgrounds.filter((name) => (looks as readonly string[]).includes(name)).length
      expect(here / share, looks[0]).toBeGreaterThan(0.7)
      expect(here / share, looks[0]).toBeLessThan(1.3)
    }
  })
})

// Scene: the gate of #144 saw eight backgrounds and asked for every one of the game (#161), the film
// sets of Pokéstar Studios among them.
describe('BACKGROUNDS', () => {
  it('holds every look of every place, each once, and the eight of #144 under their names', () => {
    expect(BACKGROUNDS).toEqual(PLACES.flat())
    expect(new Set(BACKGROUNDS).size).toBe(BACKGROUNDS.length)
    expect(PLACES).toHaveLength(32)
    expect(BACKGROUNDS).toHaveLength(81)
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
