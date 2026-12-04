import { describe, expect, it } from 'vitest'

import { crc32 } from '../patch/crc32'
import { BACKGROUNDS, backgroundOf, backgroundValues } from './background'
import { ENTRY } from './direct-entry.fixtures'

const utf8 = (text: string) => new TextEncoder().encode(text)

describe('backgroundOf', () => {
  // Scene: a replay opens twice, on the page and in the run script.
  it('gives one replay the same background every time, the one its CRC-32 picks', () => {
    const id = 'gen5ou-2718717830'
    expect(backgroundOf(id)).toBe(backgroundOf(id))
    const picked = BACKGROUNDS[crc32(utf8(id)) % BACKGROUNDS.length]
    expect(backgroundOf(id)).toBe(picked)
  })

  // Scene: a walk over invented IDs reaches every background of the set.
  it('reaches every background of the set over three hundred invented IDs', () => {
    const reached = new Set(
      Array.from({ length: 300 }, (_, n) => backgroundOf(`gen5ou-${String(n + 1)}`)),
    )
    expect(reached).toEqual(new Set(BACKGROUNDS))
  })

  // Scene: the order of the set is part of the rule; our CRC over our test replays' IDs.
  it('counts the set in its order', () => {
    expect(backgroundOf('gen5ou-2718717830')).toBe('pokemon_league_5')
    expect(backgroundOf('smogtours-gen5ou-862240')).toBe('brush')
    expect(backgroundOf('gen2ou-2718267553')).toBe('aspertia_city_autumn')
  })
})

// Scene: the gate of #144 saw eight backgrounds and asked for every one of the game (#161); the one
// that shows a hole in its floor on screen stays out.
describe('BACKGROUNDS', () => {
  it('holds 35 backgrounds, each once, the eight of #144 first and under their names', () => {
    expect(BACKGROUNDS).toHaveLength(35)
    expect(new Set(BACKGROUNDS).size).toBe(BACKGROUNDS.length)
    expect(BACKGROUNDS.slice(0, 8)).toEqual([
      'route_19',
      'castelia_city',
      'lostlorn_forest',
      'clay_tunnel',
      'giant_chasm',
      'undella_bay',
      'desert_resort',
      'pokemon_league_9',
    ])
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
