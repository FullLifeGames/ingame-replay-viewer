import { describe, expect, it } from 'vitest'

import { actionNumbers } from './gen5-bw2-action'
import { ACTION_H, ACTION_INPUT, CLIENT_C } from './gen5-bw2-action.fixtures'

const swapIn = (text: string, from: string, to: string) => {
  if (!text.includes(from)) throw new Error(`the fixture lacks ${from}`)
  return text.replace(from, to)
}
const swap = (from: string, to: string) => ({
  ...ACTION_INPUT,
  actionH: swapIn(ACTION_H, from, to),
})
const swapClient = (from: string, to: string) => ({
  ...ACTION_INPUT,
  clientC: swapIn(CLIENT_C, from, to),
})

// Scene: the player picks in Black 2's own menu, and the client answers with one BattleAction: a
// union whose `action` says which of its structs to read (#175).
describe('actionNumbers', () => {
  it('lays out a move and a switch by name', () => {
    const { bits, change } = actionNumbers(ACTION_INPUT).layouts
    expect(bits.size).toBe(8)
    expect(bits.fields.action).toEqual({ offset: 4, size: 4, bit: 10, bits: 5 })
    expect(bits.fields.move).toEqual({ offset: 4, size: 4, bit: 0, bits: 10 })
    expect(bits.fields.target).toEqual({ offset: 4, size: 4, bit: 15, bits: 4 })
    expect(change.fields.slot).toEqual({ offset: 4, size: 4, bit: 0, bits: 6 })
    expect(change.fields.pos).toEqual({ offset: 4, size: 4, bit: 15, bits: 2 })
  })

  it('names the kinds of an action', () => {
    expect(actionNumbers(ACTION_INPUT).kinds).toEqual({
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
    expect(gone('u32 deplete : 4;', 'u32 spent : 4;')).toThrow('BattleAction.change lacks deplete')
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

  // Scene: the opponent left while the player's menu stood open, and the page closes it as if its
  // time ran out (#175). The client's actions, where an earlier answer pointed, lie a fixed
  // distance after cmdLimitTime: the pointer's word, the three hints, the random word's padding.
  it("measures the client's cmdLimitTime back from its actions", () => {
    expect(actionNumbers(ACTION_INPUT).cmdLimitTime).toEqual({ before: 16, size: 4 })
  })

  it('throws by name on a client without the members of the distance', () => {
    const gone = (from: string, to: string) => () => actionNumbers(swapClient(from, to))
    expect(gone('u32 cmdLimitTime;', 'u32 cmdTime;')).toThrow(
      'BtlClient has no member cmdLimitTime',
    )
    expect(gone('const void *returnData;', 'u32 spare;')).toThrow(
      'BtlClient has no member returnData',
    )
    expect(gone('struct BtlClient {', 'struct BtlServer {')).toThrow('no struct BtlClient')
  })

  // Scene: the distance counts from the answer's pointer on, so cmdLimitTime must lie after it.
  it('refuses a client that keeps cmdLimitTime before its answer', () => {
    const moved = swapClient(
      "    const void *returnData;\n    u32 cmdLimitTime; // the menu's time\n",
      '    u32 cmdLimitTime;\n    const void *returnData;\n',
    )
    expect(() => actionNumbers(moved)).toThrow('BtlClient keeps cmdLimitTime outside its answer')
  })
})
