import { describe, expect, it } from 'vitest'

import { type BackgroundInput, backgroundNumbers } from './gen5-bw2-backgrounds'
import { BACKGROUND_INPUT as INPUT } from './gen5-bw2-backgrounds.fixtures'
import { literal } from './gen5-bw2-c'
import { listConstants } from './gen5-bw2-trainer'

// Every input here is invented; the reader's texts are in gen5-bw2-backgrounds.fixtures.ts.

/** The numbers that the fixture's function assigns to `member`, in its order. */
const assigned = (source: string, member: string) =>
  [...source.matchAll(new RegExp(`env\\.${member} = (\\w+);`, 'g'))].map(([, value = '']) =>
    literal(value),
  )

interface Row {
  fields: number[]
}
const ROWS = (JSON.parse(INPUT.types) as { types: Row[] }).types

/** What the reader says of the input with `role`'s text changed. */
const errorOf =
  (role: Exclude<keyof BackgroundInput, 'zones'>, from: string | RegExp, to: string) => () =>
    backgroundNumbers({ ...INPUT, [role]: INPUT[role].replace(from, to) })

// Scene: the game's own setups of special battles pick backgrounds that no zone names (#161).
describe("the backgrounds of the game's own setups", () => {
  const numbers = backgroundNumbers(INPUT)

  it("gives the tournament's setup its rows and terrain, and the final the variant", () => {
    const [competition, tournament] = assigned(INPUT.tournament, 'bgType')
    const terrain = assigned(INPUT.tournament, 'terrain')[0]
    expect(numbers.competition).toMatchObject({ bgType: competition, terrain })
    expect(numbers.tournament).toMatchObject({ bgType: tournament, terrain })
    expect(numbers.tournament?.alternateFieldVariant).toBe(false)
    expect(numbers.tournament_final).toEqual({ ...numbers.tournament, alternateFieldVariant: true })
    const zoneId = listConstants(INPUT.zoneList).ZONE_DRIFTVEIL_CITY
    expect(numbers.tournament?.zoneId).toBe(zoneId)
  })

  it("gives Ghetsis' class its row, on a path", () => {
    const bgType = Number(/GHETSIS, (\d+)/.exec(INPUT.classBackgrounds)?.[1])
    const { terrain } = numbers.route_19 ?? {}
    expect(numbers.ghetsis).toMatchObject({ bgType, terrain })
  })

  it("gives each tower four colours at its terrain, each from its colour's first row", () => {
    const terrains = assigned(INPUT.dungeon, 'terrain')
    for (const [at, tower] of ['black_tower', 'white_treehollow'].entries()) {
      const colours = [1, 2, 3, 4].map((n) => numbers[`${tower}_${String(n)}`])
      expect(new Set(colours.map((colour) => colour?.terrain))).toEqual(new Set([terrains[at]]))
      const shown = ROWS.map((row) => row.fields[terrains[at] ?? 0])
      const firsts = colours.map((colour) => shown.indexOf(shown[colour?.bgType ?? -1]))
      expect(firsts).toEqual(colours.map((colour) => colour?.bgType))
      expect(new Set(firsts).size).toBe(4)
    }
  })

  it("gives the brush strokes the gym's row at the two terrains that nothing names", () => {
    const { bgType } = numbers.castelia_city_gym ?? {}
    expect(numbers.brush_1?.bgType).toBe(bgType)
    expect(numbers.brush_2?.bgType).toBe(bgType)
    const named = [
      ...[...INPUT.tileTerrains.matchAll(/, (\d+) \}/g)].map(([, value]) => Number(value)),
      ...assigned(INPUT.dungeon, 'terrain'),
    ]
    expect(named).not.toContain(numbers.brush_1?.terrain)
    expect(named).not.toContain(numbers.brush_2?.terrain)
    expect(numbers.brush_1?.terrain).toBeLessThan(numbers.brush_2?.terrain ?? 0)
  })
})

// Scenes: a source at a later pin that no longer says what the reader takes from it. The errors
// name the function or the table and show no number.
describe("the game's own setups without the code the reader takes", () => {
  it('throws by name on a tournament without a branch or an assignment', () => {
    const name = 'WbtBattle_SetupBattle'
    expect(errorOf('tournament', 'isWcs == TRUE', 'isKite == TRUE')).toThrow(
      `${name} has no branch on isWcs`,
    )
    expect(errorOf('tournament', 'else', 'while (1)')).toThrow(`${name} has no else of isWcs`)
    expect(errorOf('tournament', /env\.terrain = \d+;/, '')).toThrow(
      `${name} gives env.terrain no plain number`,
    )
    expect(errorOf('tournament', 'WBT_ROUND_FINAL', 'WBT_ROUND_KITE')).toThrow(
      `${name} gives the final no alternateFieldVariant`,
    )
  })

  it('throws by name on a dungeon that takes its row elsewhere, or shows another set of colours', () => {
    const name = 'SetupInfinityDungeonBattle'
    expect(errorOf('dungeon', 'env.bgType = bgType;', 'env.bgType = kite;')).toThrow(
      `${name} takes env.bgType from elsewhere`,
    )
    const types = JSON.stringify({
      types: ROWS.map((row) => ({ ...row, fields: ROWS[5]?.fields })),
    })
    expect(() => backgroundNumbers({ ...INPUT, types })).toThrow(
      `a terrain of ${name} shows another number of colours than the set`,
    )
  })

  it("throws by name without Ghetsis' row", () => {
    expect(errorOf('classBackgrounds', 'PLASMA_GHETSIS', 'PLASMA_KITE')).toThrow(
      'TR_CLASS_BATTLE_BG_OVERRIDES gives TRAINER_CLASS_TEAM_PLASMA_GHETSIS no row',
    )
  })

  it('throws when the terrains that nothing names are not two', () => {
    expect(errorOf('tileTerrains', /\{ TILE_CLASS_KITE_0, 0 \},/, '')).toThrow(
      'the terrains that no tile class and no tower names are not two',
    )
  })
})
