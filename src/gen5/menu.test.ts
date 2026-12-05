import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from './backend/replay.fixtures'
import { answerAt, closeMenu, openMenu, readPick, refusalBlocks, reopenable, setPp } from './menu'
import { MENU_NUMBERS as NUMBERS } from './menu.fixtures'
import type { MemoryWrite } from './ram-write'

// The invented numbers of menu.fixtures.ts and adapter.fixtures.ts: a move's action is kind 11 and
// a switch's kind 5, ten bits up in the action's second word; cmdLimitTime is a word 24 bytes
// before the actions.
const ADAPTER = 0x02180000
const ACTIONS = 0x02190000

const shown = (writes: readonly MemoryWrite[]) =>
  writes.map((write) =>
    write.kind === 'bytes' ? `${write.field} ${write.bytes.join(',')}` : write.field,
  )

/** Main RAM with the client's answer: `size` bytes at ACTIONS, whose second word is `word`. */
function answer(size: number, word: number) {
  const words = new Map([
    [ADAPTER + 0x0c, size],
    [ADAPTER + 0x10, ACTIONS],
    [ACTIONS + 4, word],
  ])
  return (address: number) => words.get(address) ?? 0
}

describe('openMenu', () => {
  // Scene: the turn has played, and the game's own menu opens for the next one.
  it('opens the menu of a turn by a command with no data, returned last', () => {
    expect(shown(openMenu(NUMBERS, ADAPTER, 'turn'))).toEqual([
      'sendCmd.size 0,0',
      'sendCmd.cmd 6,0',
      'cmd 6',
      'state 2',
      'returnData 0,0,0,0',
      'returnSize 0,0,0,0',
      'returned',
    ])
  })

  // Scene: the lead fainted, or U-turn hit: the party list opens for the player's one place.
  it('opens the party list of a forced switch for the near position', () => {
    const fainted = shown(openMenu(NUMBERS, ADAPTER, 'fainted'))
    expect(fainted.slice(0, 4)).toEqual([
      'sendCmd.data 1',
      'sendCmd.size 1,0',
      'sendCmd.cmd 9,0',
      'cmd 9',
    ])
    const midTurn = shown(openMenu(NUMBERS, ADAPTER, 'midTurn'))
    expect(midTurn[0]).toBe('sendCmd.data 1')
    expect(midTurn[3]).toBe('cmd 13')
  })
})

describe('readPick', () => {
  // Scene: the player picked Tackle.
  it('reads a move by its number', () => {
    const word = 33 + 11 * 2 ** 10 + 3 * 2 ** 15
    expect(readPick(NUMBERS, ADAPTER, answer(8, word))).toEqual({ kind: 'move', move: 33 })
  })

  // Scene: the player picked the party list's third Pokémon.
  it('reads a switch by the slot in the party order of now', () => {
    const word = 2 + 5 * 2 ** 10
    expect(readPick(NUMBERS, ADAPTER, answer(8, word))).toEqual({ kind: 'switch', slot: 2 })
  })

  // Scene: BattleClient_SetAutoChangeActions or BattleClient_SetSelectedChangeActions found
  // nobody to send and answered with size 0 over old bytes. A forced list that finds nobody
  // answers one whole action instead.
  it('reads no pick from an answer of no size', () => {
    expect(readPick(NUMBERS, ADAPTER, answer(0, 2 + 5 * 2 ** 10))).toEqual({ kind: 'none' })
  })

  // Scene: the player ran or used an item, or the client had nothing to ask.
  it('names an action that is neither a move nor a switch', () => {
    const read = (kind: number) => () => readPick(NUMBERS, ADAPTER, answer(8, kind * 2 ** 10))
    expect(read(6)).toThrow('the player picked BATTLE_ACTION_NULL')
    expect(read(29)).toThrow('the player picked an action that bw2.json does not name')
  })
})

// Scene: a live battle's PP comes from outside, and the move's button must show it.
describe('setPp', () => {
  it('empties the move, then adds the PP wanted', () => {
    expect(setPp({ monId: 4, move: 1 }, { pp: 3, maxpp: 24 })).toEqual([
      { command: 'SC_OP_SUBTRACT_PP', args: [4, 1, 24] },
      { command: 'SC_OP_ADD_PP', args: [4, 1, 3] },
    ])
  })

  it('leaves a move with no PP empty', () => {
    expect(setPp({ monId: 4, move: 1 }, { pp: 0, maxpp: 24 })).toHaveLength(1)
  })
})

// Scene: the player's menu stands open, an earlier answer pointed at the client's actions, and the
// opponent leaves or the turn's time runs out.
describe('closeMenu', () => {
  it('keeps the actions that an answer points at', () => {
    expect(answerAt(NUMBERS, ADAPTER, answer(8, 0))).toBe(ACTIONS)
    expect(answerAt(NUMBERS, ADAPTER, answer(0, 0))).toBeUndefined()
  })

  it('closes the menu by a cmdLimitTime not 0 before the kept actions', () => {
    expect(closeMenu(NUMBERS, ACTIONS)).toEqual([
      { kind: 'bytes', field: 'cmdLimitTime', address: ACTIONS - 24, bytes: [1, 0, 0, 0] },
    ])
  })

  // Scene: the game answered for the player; the next menu must stay open until a pick.
  it('clears cmdLimitTime once the game answered, so the next menu stays open', () => {
    expect(reopenable(NUMBERS, ACTIONS)).toEqual([
      { kind: 'bytes', field: 'cmdLimitTime', address: ACTIONS - 24, bytes: [0, 0, 0, 0] },
    ])
  })
})

// Scene: the player picked a move that Showdown refuses; the reason prints in the text box before
// the same menu opens again.
describe('refusalBlocks', () => {
  it('prints the reason over the carrier line, a block per page', () => {
    const reason = "Ferrothorn can't use Leech Seed now. Pick another move."
    const { blocks, fallbacks } = refusalBlocks(REPLAY_NUMBERS, reason)
    expect(blocks.map(({ name, print }) => [name, print])).toEqual([
      ['refused1', "Ferrothorn can't use Leech Seed\nnow. Pick another move."],
    ])
    expect(blocks[0]?.commands[0]?.command).toBe('SC_MSG_STD')
    expect(fallbacks).toEqual([])
  })
})
