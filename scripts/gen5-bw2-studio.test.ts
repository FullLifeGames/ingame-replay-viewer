import { describe, expect, it } from 'vitest'

import { BACKGROUNDS } from '../src/gen5/background'
import type { BackgroundNumbers } from '../src/gen5/bw2-numbers'
import { backgroundNumbers } from './gen5-bw2-backgrounds'
import { BACKGROUND_INPUT as INPUT } from './gen5-bw2-backgrounds.fixtures'
import { studioSets } from './gen5-bw2-studio'

// Every input here is invented; the reader's texts are in gen5-bw2-backgrounds.fixtures.ts, whose
// lists have lengths of their own.

interface Row {
  light: boolean
  seasonal: boolean
  fields: number[]
  stages: number[]
  kite: number[]
}
interface Resources {
  models: (number | null)[]
  animations: (number | null)[][]
}
const ROWS = (JSON.parse(INPUT.types) as { types: Row[] }).types
const FIELDS = (JSON.parse(INPUT.fields) as { fields: Resources[] }).fields
const STAGES = (JSON.parse(INPUT.stages) as { stages: Resources[] }).stages

/** The background table as the game holds it: row behind row, with no bound between them. */
const TABLE = ROWS.flatMap(({ light, seasonal, fields, stages, kite }) => [
  Number(light),
  Number(seasonal),
  ...fields,
  ...stages,
  ...kite,
])
const WORD = 2 ** 32
const GROUNDS_BEHIND = ROWS[0]?.fields.length ?? 0

/** What the game's view shows for `numbers`: a product and a sum of words wrap, and a row without
 * seasons shows the first variant. */
function shownBy({ bgType, terrain, season }: BackgroundNumbers) {
  const width = TABLE.length / ROWS.length
  const row = Number((BigInt(bgType) * BigInt(width)) % BigInt(WORD))
  const at = (row + 2 + terrain) % WORD
  const variant = TABLE[row + 1] ? season : 0
  const backdrop = FIELDS[TABLE[at] ?? -1]
  return {
    light: TABLE[row],
    model: backdrop?.models[variant],
    animations: backdrop?.animations.map((list) => list[variant]),
    ground: STAGES[TABLE[at + GROUNDS_BEHIND] ?? -1]?.models.slice(0, 2),
  }
}

const numbers = backgroundNumbers(INPUT)
const named = new Set(ROWS.flatMap((row) => row.fields))
const films = FIELDS.filter(
  ({ models }, at) => !named.has(at) && models.filter((model) => model !== null).length > 1,
)
const ofStudio = BACKGROUNDS.filter((name) => name.startsWith('studio_'))

// Scene: the game's files hold film sets that no battle's background names (#161).
describe('studioSets', () => {
  it('counts the backdrops that no row names and that have more than one look', () => {
    const sets = studioSets({ rows: ROWS, fields: FIELDS, stages: STAGES })
    expect(sets.map(({ backdrop }) => FIELDS[backdrop])).toEqual(films)
    expect(films.length).toBeGreaterThan(1)
    const looks = films.map(({ models }) => models.flatMap((m, at) => (m === null ? [] : [at])))
    expect(sets.map((set) => set.looks)).toEqual(looks)
  })
})

// Scene: a film set stands in a battle through a place past the end of a row's lists.
describe('the film sets of Pokéstar Studios', () => {
  it('each show their own look and its animations, unlit, on the floor of the gym', () => {
    expect(ofStudio.length).toBeGreaterThan(0)
    const floor = shownBy(numbers.castelia_city_gym as BackgroundNumbers).ground
    for (const name of ofStudio) {
      const [set, look] = name.split('_').slice(1).map(Number)
      const film = films[(set ?? 0) - 1]
      const variant = film?.models.flatMap((m, at) => (m === null ? [] : [at]))[(look ?? 0) - 1]
      expect(shownBy(numbers[name] as BackgroundNumbers), name).toEqual({
        light: 0,
        model: film?.models[variant ?? -1],
        animations: film?.animations.map((list) => list[variant ?? -1]),
        ground: floor,
      })
    }
  })

  it('keep a first look on a row of the table, in spring', () => {
    const spring = numbers.route_19?.season
    expect(numbers[ofStudio[0] ?? '']).toMatchObject({ season: spring })
    expect(numbers[ofStudio[0] ?? '']?.bgType).toBeLessThan(ROWS.length)
  })

  it('throw by name when no place shows the set, or when the file holds no such set', () => {
    const types = (change: (row: Row) => Row) => JSON.stringify({ types: ROWS.map(change) })
    const bare = types((row) => ({ ...row, kite: row.kite.map(() => 0) }))
    expect(() => backgroundNumbers({ ...INPUT, types: bare })).toThrow(
      `no place of the background table shows ${ofStudio[0] ?? ''}`,
    )
    const plain = JSON.stringify({
      fields: FIELDS.map((field) => ({ ...field, models: field.models.slice(0, 1) })),
    })
    expect(() => backgroundNumbers({ ...INPUT, fields: plain })).toThrow(
      `the backdrops hold no ${ofStudio[0] ?? ''}`,
    )
  })
})
