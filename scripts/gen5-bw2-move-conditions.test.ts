import { describe, expect, it } from 'vitest'

import { moveConditions } from './gen5-bw2-move-conditions'
import {
  healBlockData,
  MOVE_CONDITIONS_INPUT as INPUT,
  perishSongData,
  wrapData,
} from './gen5-bw2-move-conditions.fixtures'

// Scene: Misdreavus sings Perish Song and traps Skarmory with Mean Look (#162). Each Pokémon that
// hears the song takes the condition with the turns of the move's data, and the trapped one a
// value that names its trapper.
describe('moveConditions', () => {
  it("reads Perish Song's turns and Mean Look's value by the trapper from the invented sources", () => {
    expect(moveConditions(INPUT)).toMatchObject({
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

// Scene: Celebi seeds Suicune, Shuckle wraps Murkrow, and Encore and Taunt hold their targets
// (#162). Each value is the one its handler or the move's data builds, by its maker's fields.
describe('the conditions that last across turns', () => {
  const read = moveConditions(INPUT)

  it("reads Leech Seed's value by the seeder's position (MakeConditionParamPermanent)", () => {
    expect(read.seeder).toEqual({ base: 3 << 10, perPos: 1 << 14 })
  })

  it("reads Wrap's value at its most turns by the binder and the move (Condition_SetParam)", () => {
    expect(read.binder).toEqual({ base: (5 << 10) | (9 << 2), perMon: 1 << 20, perMove: 1 << 18 })
  })

  it("reads Encore's and Taunt's turns, a turn more for a target that acted", () => {
    expect(read.encore).toEqual({ base: (4 << 10) | (6 << 2), acted: 1 << 2, perMove: 1 << 14 })
    expect(read.taunt).toEqual({ base: (4 << 10) | (5 << 2), acted: 1 << 2 })
  })

  it("reads the effects of Leech Seed's and a binding move's damage", () => {
    expect(read.leechSeedEffect).toBe(0x51a + 0x2c)
    expect(read.bindEffects).toEqual({ MOVE_WRAP: 0x3d1, MOVE_BIND: 0x3d4 })
  })

  it("refuses Wrap's data with a condition that names no binder", () => {
    expect(() => moveConditions({ ...INPUT, wrapData: wrapData(4) })).toThrow(
      new Error("Wrap's data: its condition lasts no turns that name its binder"),
    )
  })

  it("refuses Wrap's data for another condition", () => {
    expect(() => moveConditions({ ...INPUT, wrapData: wrapData(5, 'CONDITION_YAWN') })).toThrow(
      new Error("Wrap's data: no CONDITION_BIND"),
    )
  })

  it('refuses a Condition_SetParam that puts the param of a binder another way', () => {
    const conditionC = INPUT.conditionC.replace('(((u32)value << 20) >> 2)', 'value')
    expect(() => moveConditions({ ...INPUT, conditionC })).toThrow(
      new Error('Condition_SetParam: no shifted param for BTL_CONDITION_TYPE_DEPEND_MON_TURNS'),
    )
  })

  it('refuses a HandlerTaunt with no turns of its own', () => {
    const movesC = INPUT.movesC.replace('u8 turns = 5;', 'u8 turns = count;')
    expect(() => moveConditions({ ...INPUT, movesC })).toThrow(
      new Error('HandlerTaunt: the turns is no number literal'),
    )
  })

  it('refuses a HandlerEncore that adds no turn for a target that acted', () => {
    const movesC = INPUT.movesC.replace(
      /if \(GetTurnFlag\(target, 2\)\) \{\s*turns\+\+;\s*\}\n/,
      '',
    )
    expect(() => moveConditions({ ...INPUT, movesC })).toThrow(
      new Error('HandlerEncore: no turn more for a target that acted'),
    )
  })

  it("refuses a binding move's effect that goes out between two positions", () => {
    const conditionsC = INPUT.conditionsC.replace('effectArg2 = 11;', 'effectArg2 = pos;')
    expect(() => moveConditions({ ...INPUT, conditionsC })).toThrow(
      new Error('ConditionEndTurnBind: its effect goes out at more than the held Pokémon'),
    )
  })

  it("refuses a Leech Seed's damage whose effect is no sum of two literals", () => {
    const conditionsC = INPUT.conditionsC.replace('message += 0x2c;', 'message += step;')
    expect(() => moveConditions({ ...INPUT, conditionsC })).toThrow(
      new Error('ConditionEndTurnLeechSeed: the step to its effect is no number literal'),
    )
  })
})

// Scene: Alakazam disables, torments and heal blocks Blissey, and seals its moves with Imprison
// (#226). Each value is the one that the move's handler or its data builds, by its maker's fields.
describe('the conditions of the moves that the menu bars', () => {
  const read = moveConditions(INPUT)

  it("reads Torment's value for good (MakeConditionPermanent)", () => {
    expect(read.torment).toBe(3 << 10)
  })

  it("reads Disable's value by the move it holds, a turn more for a target that acted", () => {
    expect(read.disable).toEqual({ base: (4 << 10) | (7 << 2), acted: 1 << 2, perMove: 1 << 14 })
  })

  it("reads Heal Block's value from the turns of its move data", () => {
    expect(read.healBlock).toBe((4 << 10) | (8 << 2))
  })

  it("reads Imprison's field effect and its value by its user", () => {
    expect(read.imprison).toEqual({ effect: 19, base: 2 << 10, perMon: 1 << 2 })
  })

  it.each([
    [
      'a Cursed Body that disables for other turns',
      { abilitiesC: INPUT.abilitiesC.replace('turns = 7;', 'turns = 6;') },
      "HandlerCursedBody: not HandlerDisable's turns",
    ],
    [
      'a HandlerDisable that adds no turn for a target that acted',
      { movesC: INPUT.movesC.replace('turns = 7;\n    if', 'turns = 7;\n    while') },
      'HandlerDisable: no turn more for a target that acted',
    ],
    [
      'a HandlerTorment with a value of another maker',
      { movesC: INPUT.movesC.replace('= MakeConditionPermanent()', '= MakeOther()') },
      'HandlerTorment: no value MakeConditionPermanent()',
    ],
    [
      'a HandlerImprison with a value of another maker',
      { movesC: INPUT.movesC.replace('MakeConditionDependPoke(monId)', 'MakeOther(monId)') },
      'HandlerImprison: no value MakeConditionDependPoke(monId)',
    ],
    [
      'a HandlerImprison with an effect of another name',
      { movesC: INPUT.movesC.replace('param->effect = 19;', 'param->effect = 3;') },
      'HandlerImprison: its effect is not FIELD_CONDITION_IMPRISON',
    ],
    [
      "Heal Block's data for another condition",
      { healBlockData: healBlockData(4, 'CONDITION_YAWN') },
      "Heal Block's data: no CONDITION_HEAL_BLOCK",
    ],
  ] as const)('refuses %s', (_, changed, message) => {
    expect(() => moveConditions({ ...INPUT, ...changed })).toThrow(new Error(message))
  })
})

// Scene: a Choice Scarf locks Mew into the move it used, and the page sets that condition for the
// game's menu (#241).
describe('the Choice lock', () => {
  it("reads the lock's value for good, with a step per move (MakeConditionParamPermanent)", () => {
    expect(moveConditions(INPUT).choiceLock).toEqual({ base: 3 << 10, perMove: 1 << 14 })
  })

  it.each([
    [
      'a lock with a value of another maker',
      { itemsC: INPUT.itemsC.replace('= MakeConditionParamPermanent(move)', '= MakeOther(move)') },
      'HandlerChoiceItemCommonMoveLock: no CONDITION_CHOICE_LOCK with MakeConditionParamPermanent(move)',
    ],
    [
      'a lock that sets another condition',
      {
        itemsC: INPUT.itemsC.replace(
          '= CONDITION_CHOICE_LOCK;\n        param',
          '= CONDITION_ENCORE;\n        param',
        ),
      },
      'HandlerChoiceItemCommonMoveLock: no CONDITION_CHOICE_LOCK with MakeConditionParamPermanent(move)',
    ],
    [
      'an item change that cures another condition',
      { itemsC: INPUT.itemsC.replace('CONDITION_CHOICE_LOCK;\n}', 'CONDITION_ENCORE;\n}') },
      'HandlerChoiceItemCommonItemChange: no cure of CONDITION_CHOICE_LOCK',
    ],
  ] as const)('refuses %s', (_, changed, message) => {
    expect(() => moveConditions({ ...INPUT, ...changed })).toThrow(new Error(message))
  })
})
