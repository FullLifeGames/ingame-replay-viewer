import { describe, expect, it } from 'vitest'

import { moveConditions } from './gen5-bw2-move-conditions'
import { MOVE_CONDITIONS_INPUT as INPUT, perishSongData } from './gen5-bw2-move-conditions.fixtures'

// Scene: Misdreavus sings Perish Song and traps Skarmory with Mean Look (#162). Each Pokémon that
// hears the song takes the condition with the turns of the move's data, and the trapped one a
// value that names its trapper.
describe('moveConditions', () => {
  it("reads Perish Song's turns and Mean Look's value by the trapper from the invented sources", () => {
    expect(moveConditions(INPUT)).toEqual({
      perishSong: (4 << 10) | (7 << 2),
      trapper: { base: 2 << 10, perMon: 1 << 2 },
    })
  })

  it("refuses Perish Song's data with a condition that lasts no number of turns", () => {
    expect(() => moveConditions({ ...INPUT, perishSongData: perishSongData(3) })).toThrow(
      new Error("Perish Song's data: its condition lasts no number of turns"),
    )
  })

  it("refuses Perish Song's data for another condition", () => {
    const data = perishSongData(4, 'CONDITION_YAWN')
    expect(() => moveConditions({ ...INPUT, perishSongData: data })).toThrow(
      new Error("Perish Song's data: no CONDITION_PERISH_SONG"),
    )
  })

  it('refuses a HandlerSpiderWeb that builds its value another way', () => {
    const movesC = INPUT.movesC.replace('BtlCalc_MakePokeCondition(monId)', 'MakeOther(monId)')
    expect(() => moveConditions({ ...INPUT, movesC })).toThrow(
      new Error('HandlerSpiderWeb: no value BtlCalc_MakePokeCondition(monId)'),
    )
  })

  it('refuses a BtlCalc_MakePokeCondition that keeps the mon ID elsewhere', () => {
    const calcC = INPUT.calcC.replace('common.turns = monId', 'common.turns = 0')
    expect(() => moveConditions({ ...INPUT, calcC })).toThrow(
      new Error('BtlCalc_MakePokeCondition: no type and mon ID in common'),
    )
  })
})
