import { describe, expect, it } from 'vitest'

import { turnCheck, type TurnCheckInput } from './gen5-bw2-turn-check'
import { TURN_CHECK_INPUT as INPUT } from './gen5-bw2-turn-check.fixtures'

/** The reader's error on INPUT with `from` of one source as `to`. */
function refused(role: keyof TurnCheckInput, from: string, to: string) {
  const changed = INPUT[role].replace(from, to)
  expect(changed).not.toBe(INPUT[role])
  return expect(() => turnCheck({ ...INPUT, [role]: changed }))
}

// Scene: at a turn's end the server counts Taunt, Encore and a bind down over the Pokémon in place
// and tells the client once (#202).
describe('turnCheck', () => {
  it('reads the conditions walked, the free slots, the pack and the turns of a value', () => {
    expect(turnCheck(INPUT)).toEqual({
      walked: 6,
      emptyMonIds: [21, 5, 60, 12],
      monIdBits: 7,
      turns: { step: 1 << 2, values: 1 << 8 },
    })
  })

  it('refuses a check that puts its command inside the loop', () => {
    const put =
      '    BtlServerCmdQueue_Put(flow->queue, SC_OP_CONDITION_TURN_CHECK, (u8)count, (u8)index, BtlCalc_PackMonIDs(monIds));\n'
    const inside = INPUT.flowC
      .replace(put, '')
      .replace('        for (i = 0', `${put}        for (i = 0`)
    expect(() => turnCheck({ ...INPUT, flowC: inside })).toThrow(
      new Error('ServerControl_TurnCheckConditions: no one command after its loop'),
    )
  })

  it('refuses a check that puts its command twice', () => {
    const second = 'return ServerControl_CheckExpGain(flow, SC_OP_CONDITION_TURN_CHECK)'
    refused('flowC', 'return ServerControl_CheckExpGain(flow)', second).toThrow(
      new Error('ServerControl_TurnCheckConditions: no one command after its loop'),
    )
  })

  it('refuses a check that walks its conditions another way', () => {
    refused('flowC', 'GetConditionByIndex(index++)', 'GetConditionByIndex(++index)').toThrow(
      new Error('ServerControl_TurnCheckConditions: no walk over every condition to the zero'),
    )
  })

  it('refuses an array of mon IDs with another count of starts than slots', () => {
    refused('flowC', '{ 21, 5, 60, 12 }', '{ 21, 5, 60 }').toThrow(
      new Error('ServerControl_TurnCheckConditions: no start for each slot of its mon IDs'),
    )
  })

  it('refuses a pack of other slots, and one whose mask is no mon ID', () => {
    const parts = new Error(
      'BtlCalc_PackMonIDs: its slots or its mask part from the mon IDs it takes',
    )
    refused('calcC', 'i < 4', 'i < 3').toThrow(parts)
    refused('calcC', '0x7f', '0x3f').toThrow(parts)
  })

  it('refuses a table of another count of conditions than its bound', () => {
    refused('tablesC', 'CONDITION_CURSE, ', '').toThrow(
      new Error('GetConditionByIndex: its table holds another count of conditions'),
    )
  })

  it('refuses a tick that counts sleep or confusion', () => {
    refused('pokeparamC', ' || index == CONDITION_CONFUSION', '').toThrow(
      new Error('BattleMon_TickCondition: sleep and confusion do not stay out'),
    )
  })

  it("refuses a tick that clears at another count than a condition's turns", () => {
    refused('pokeparamC', '>= turns', '> turns').toThrow(
      new Error("BattleMon_TickCondition: no count up to a condition's turns"),
    )
  })
})
