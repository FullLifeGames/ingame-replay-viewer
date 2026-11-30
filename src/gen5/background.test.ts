import { describe, expect, it } from 'vitest'

import { crc32 } from '../patch/crc32'
import { BACKGROUND_ZONES, backgroundOf, backgroundValues } from './background'
import { ENTRY } from './direct-entry.fixtures'

const utf8 = (text: string) => new TextEncoder().encode(text)

describe('backgroundOf', () => {
  // Scene: a replay opens twice, on the page and in the run script.
  it('gives one replay the same zone every time, the one its CRC-32 picks', () => {
    const id = 'gen5ou-2718717830'
    expect(backgroundOf(id)).toBe(backgroundOf(id))
    const picked = BACKGROUND_ZONES[crc32(utf8(id)) % BACKGROUND_ZONES.length]
    expect(backgroundOf(id)).toBe(picked)
  })

  // Scene: a walk over invented IDs reaches every background of the set.
  it('reaches every zone of the set over a hundred invented IDs', () => {
    const reached = new Set(
      Array.from({ length: 100 }, (_, n) => backgroundOf(`gen5ou-${String(n + 1)}`)),
    )
    expect(reached).toEqual(new Set(BACKGROUND_ZONES))
  })

  // Scene: the order of the set is part of the rule; our CRC over our test replays' IDs.
  it('counts the set in its order, each zone once', () => {
    expect(backgroundOf('gen5ou-2718717830')).toBe('desert_resort')
    expect(backgroundOf('smogtours-gen5ou-862240')).toBe('pokemon_league_9')
    expect(backgroundOf('gen2ou-2718267553')).toBe('lostlorn_forest')
    expect(new Set(BACKGROUND_ZONES).size).toBe(BACKGROUND_ZONES.length)
  })
})

// Scene: a numbers file made before a zone joined the set.
describe('backgroundValues', () => {
  it("gives the zone's record and throws by name on a zone the numbers lack", () => {
    expect(backgroundValues(ENTRY.backgrounds, 'castelia_city')).toEqual(
      ENTRY.backgrounds.castelia_city,
    )
    expect(() => backgroundValues(ENTRY.backgrounds, 'kite_hill')).toThrow(
      'the numbers list no background kite_hill',
    )
  })
})
