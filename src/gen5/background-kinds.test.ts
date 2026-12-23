import { describe, expect, it } from 'vitest'

import { crc32 } from '../patch/crc32'
import { buildBattleScript } from '../script/build'
import { type FormatKind, formatKind } from '../script/format-group'
import { DOUBLES_REPLAYS, REPLAYS, replayScript } from '../script/testing'
import { type BackgroundName, BACKGROUNDS, backgroundOf, KIND_PLACES, PLACES } from './background'
import { PLAYED_GENS } from './backend/replay'

const KINDS = Object.keys(KIND_PLACES) as FormatKind[]
const PASSWORD = '-0123456789abcdefghijklmnopqrstupw'

/** One format of each kind, as `|tier|` names it. */
const FORMATS: Readonly<Record<FormatKind, string>> = {
  random: '[Gen 5] Random Battle',
  doubles: '[Gen 5] VGC 2013',
  ubers: '[Gen 5] Ubers',
  ou: '[Gen 5] OU',
  other: '[Gen 5] LC',
}

/** The looks of the place whose first look is `place`. */
const looksOf = (place: string): readonly BackgroundName[] =>
  PLACES.find((looks) => looks[0] === place) ?? []

const looksOfKind = (kind: FormatKind) => KIND_PLACES[kind].flatMap(looksOf)

/** The test replays Black 2 plays, the double among them. */
const PLAYED = [...REPLAYS, ...DOUBLES_REPLAYS].filter(({ id }) =>
  PLAYED_GENS.includes(replayScript(id).gen),
)

// Scene: an OU final and a random battle open in Black 2; each stands on a place of its kind of
// format (#222).
describe('the places of each kind of format', () => {
  it('lists the places of each kind', () => {
    expect(KIND_PLACES).toEqual({
      ou: [5, 6, 7, 8, 9].map((n) => `pokemon_league_${String(n)}`),
      ubers: ['ns_castle_5', 'dragonspiral_tower_9', 'giant_chasm', 'ghetsis'],
      doubles: ['castelia_city_gym', 'tournament', 'competition'],
      random: [
        'route_19',
        'castelia_city',
        'lostlorn_forest',
        'clay_tunnel',
        'undella_bay',
        'desert_resort',
        'mistralton_cave',
      ],
      other: [
        'black_tower_1',
        'white_treehollow_1',
        'brush',
        ...[2, 3, 4, 5, 6, 8, 9].map((set) => `studio_${String(set)}_1`),
        'studio_10_3',
        'studio_11_1',
        'studio_13_1',
      ],
    })
  })

  it('gives every place of the set to one kind alone', () => {
    const listed: string[] = KINDS.flatMap((kind) => [...KIND_PLACES[kind]])
    expect(listed.toSorted()).toEqual(PLACES.map((looks) => looks[0]).toSorted())
    expect(new Set(listed).size).toBe(listed.length)
  })
})

describe('the background of a replay', () => {
  it('holds every Gen 1 to 5 test replay to a place of its kind, from either side', () => {
    expect(PLAYED.map(({ id }) => id)).toContain('gen5vgc2013-2715845058')
    for (const { id, log } of PLAYED) {
      const script = replayScript(id)
      const background = backgroundOf(script, id)
      expect(looksOfKind(formatKind(script)), id).toContain(background)
      expect(backgroundOf(script, id), id).toBe(background)
      expect(backgroundOf(buildBattleScript(log, 'p2'), id), id).toBe(background)
    }
  })

  it('takes a place of the group and a look of the place by the ID’s number', () => {
    const id = 'gen5ou-2718717830'
    const crc = crc32(new TextEncoder().encode(id))
    for (const kind of KINDS) {
      const places = KIND_PLACES[kind]
      const looks = looksOf(places[crc % places.length] ?? '')
      expect(backgroundOf({ format: FORMATS[kind] }, id), kind).toBe(
        looks[Math.floor(crc / places.length) % looks.length],
      )
    }
  })

  // Scene: our CRC over our test replays' IDs; the order of a group's places is part of the rule.
  it.each([
    ['gen5ou-2718717830', 'pokemon_league_5'],
    ['smogtours-gen5ou-862240', 'pokemon_league_9'],
    ['gen5randombattle-2732505880', 'aspertia_city_autumn_water'],
    ['gen5vgc2013-2715845058', 'tournament_final'],
  ])('plays %s on %s', (id, background) => {
    expect(backgroundOf(replayScript(id), id)).toBe(background)
  })

  // Scene: one replay lands on a mix, on the page and in the run script alike (#179, #204).
  it('gives a replay the mix its ID picks', () => {
    const random = { format: FORMATS.random }
    expect(backgroundOf(random, 'gen5ou-3')).toBe('undella_bay_earth')
    expect(backgroundOf(random, 'gen5ou-7')).toBe('undella_bay_leaves')
    expect(backgroundOf(random, 'gen5ou-8')).toBe('route_19_summer_ice')
  })

  it('takes a double by its game type as well as by its format’s name', () => {
    const script = { format: '[Gen 5] OU', doubles: { line: 3 } }
    expect(looksOfKind('doubles')).toContain(backgroundOf(script, 'gen5ou-1'))
  })

  it('is the same with and without the password part of a private replay’s ID', () => {
    for (let n = 1; n <= 50; n += 1) {
      const id = `gen5ou-${String(n)}`
      const script = { format: FORMATS.other }
      expect(backgroundOf(script, `${id}${PASSWORD}`), id).toBe(backgroundOf(script, id))
    }
  })

  it('is the first look of the kind’s first place without an ID', () => {
    for (const kind of KINDS)
      expect(backgroundOf({ format: FORMATS[kind] })).toBe(KIND_PLACES[kind][0])
  })

  // Scene: many replays of one kind of format in a row.
  it.each(KINDS)('gives each %s place its share and reaches every look of the kind', (kind) => {
    const count = 6000
    const played = Array.from({ length: count }, (_, n) =>
      backgroundOf({ format: FORMATS[kind] }, `gen5ou-${String(n + 1)}`),
    )
    expect(new Set(played)).toEqual(new Set(looksOfKind(kind)))
    const share = count / KIND_PLACES[kind].length
    for (const place of KIND_PLACES[kind]) {
      const here = played.filter((name) => looksOf(place).includes(name)).length
      expect(here / share, place).toBeGreaterThan(0.7)
      expect(here / share, place).toBeLessThan(1.3)
    }
  })

  it('reaches every look of the set over the five kinds', () => {
    expect(new Set(KINDS.flatMap(looksOfKind))).toEqual(new Set(BACKGROUNDS))
  })
})
