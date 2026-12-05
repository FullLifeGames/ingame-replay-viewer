import { describe, expect, it } from 'vitest'

import { actionNumbers } from './gen5-bw2-action'
import { ACTION_H } from './gen5-bw2-action.fixtures'

const swap = (from: string, to: string) => {
  if (!ACTION_H.includes(from)) throw new Error(`the fixture lacks ${from}`)
  return ACTION_H.replace(from, to)
}

// Scene: the player picks in Black 2's own menu, and the client answers with one BattleAction: a
// union whose `action` says which of its structs to read (#175).
describe('actionNumbers', () => {
  it('lays out a move and a switch by name', () => {
    const { bits, change } = actionNumbers(ACTION_H).layouts
    expect(bits.size).toBe(8)
    expect(bits.fields.action).toEqual({ offset: 4, size: 4, bit: 10, bits: 5 })
    expect(bits.fields.move).toEqual({ offset: 4, size: 4, bit: 0, bits: 10 })
    expect(bits.fields.target).toEqual({ offset: 4, size: 4, bit: 15, bits: 4 })
    expect(change.fields.slot).toEqual({ offset: 4, size: 4, bit: 0, bits: 6 })
    expect(change.fields.pos).toEqual({ offset: 4, size: 4, bit: 15, bits: 2 })
  })

  it('names the kinds of an action', () => {
    expect(actionNumbers(ACTION_H).kinds).toEqual({
      BATTLE_ACTION_SKIP: 4,
      BATTLE_ACTION_CHANGE: 5,
      BATTLE_ACTION_NULL: 6,
      BATTLE_ACTION_FIGHT: 11,
    })
  })

  it('throws by name on a missing struct, member or kind', () => {
    const gone = (from: string, to: string) => () => actionNumbers(swap(from, to))
    expect(gone('} change;', '} item;')).toThrow('BattleAction has no struct change')
    expect(gone('u32 slot : 6;', 'u32 seat : 6;')).toThrow('BattleAction.change lacks slot')
    expect(gone('u32 move : 10;', 'u32 item : 10;')).toThrow('BattleAction.bits lacks move')
    expect(gone('BATTLE_ACTION_CHANGE,', 'BATTLE_ACTION_SWAP,')).toThrow(
      "an action's kinds lack BATTLE_ACTION_CHANGE",
    )
    expect(gone('union BattleAction {', 'union BattleOrder {')).toThrow('no union BattleAction')
  })

  // Scene: the answer's kind is read before the page knows which struct holds the rest.
  it('refuses a union whose structs keep the kind in two places', () => {
    const moved = swap('u32 slot : 6;', 'u32 slot : 7;')
    expect(() => actionNumbers(moved)).toThrow('BattleAction keeps action at two places')
  })

  // Scene: the answer's size counts whole actions, so one size must hold for every struct.
  it('refuses a union whose structs differ in size', () => {
    const wide = swap('u32 pos : 2;', 'u32 pos : 2; u32 more;')
    expect(() => actionNumbers(wide)).toThrow("BattleAction's structs differ in size")
  })
})
