import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from './backend/replay.fixtures'
import {
  answerAt,
  closeMenu,
  fillPositions,
  openMenu,
  readPicks,
  refusalBlocks,
  reopenable,
  setPp,
} from './menu'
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

/** Main RAM with the client's answer: an action of eight bytes at ACTIONS for each of `actions`,
 * its second word. */
function answer(...actions: readonly number[]) {
  const words = new Map([
    [ADAPTER + 0x0c, 8 * actions.length],
    [ADAPTER + 0x10, ACTIONS],
    ...actions.map((word, i): [number, number] => [ACTIONS + 8 * i + 4, word]),
  ])
  return (address: number) => words.get(address) ?? 0
}

describe('openMenu', () => {
  // Scene: the turn has played, and the game's own menu opens for the next one.
  it('opens the menu of a turn by a command with no data, returned last', () => {
    expect(shown(openMenu(NUMBERS, ADAPTER, { menu: 'turn' }))).toEqual([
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
    const fill = fillPositions(NUMBERS.battle.single, [0])
    const fainted = shown(openMenu(NUMBERS, ADAPTER, { menu: 'fainted', fill }))
    expect(fainted.slice(0, 4)).toEqual([
      'sendCmd.data 1',
      'sendCmd.size 1,0',
      'sendCmd.cmd 9,0',
      'cmd 9',
    ])
    const midTurn = shown(openMenu(NUMBERS, ADAPTER, { menu: 'midTurn', fill }))
    expect(midTurn[0]).toBe('sendCmd.data 1')
    expect(midTurn[3]).toBe('cmd 13')
  })

  // Scene: both Pokémon of a double fainted in one turn, or the second one's U-turn hit (#199).
  it('opens the party list of a double for each place to fill, a byte each', () => {
    const open = (menu: 'fainted' | 'midTurn', places: readonly number[]) =>
      shown(
        openMenu(NUMBERS, ADAPTER, { menu, fill: fillPositions(NUMBERS.battle.double, places) }),
      ).slice(0, 2)
    expect(open('fainted', [0, 1])).toEqual(['sendCmd.data 2,4', 'sendCmd.size 2,0'])
    expect(open('midTurn', [1])).toEqual(['sendCmd.data 4', 'sendCmd.size 1,0'])
  })

  // The client answers a list for no place with an empty action and shows no list.
  it('throws by name on a party list with no place to fill', () => {
    const open = () => openMenu(NUMBERS, ADAPTER, { menu: 'fainted', fill: [] })
    expect(open).toThrow('the party list fainted has no place to fill')
  })

  it('throws by name on a command that bw2.json lacks', () => {
    const adapterCommands = Object.fromEntries(
      Object.entries(NUMBERS.adapterCommands).filter(([name]) => !name.endsWith('FAINTED')),
    )
    const open = () =>
      openMenu({ ...NUMBERS, adapterCommands }, ADAPTER, { menu: 'fainted', fill: [1] })
    expect(open).toThrow('bw2.json names no BTL_ACMD_SELECT_CHANGE_FAINTED')
  })
})

/** The second word of a move's action: the move's number, its kind and its target. */
const fight = (move: number, target: number) => move + 11 * 2 ** 10 + target * 2 ** 15
/** The second word of a switch's action: the party slot, its kind and the place it fills. */
const change = (slot: number, place: number) => slot + 5 * 2 ** 10 + place * 2 ** 15
/** The word of an action of `kind` alone. */
const action = (kind: number) => kind * 2 ** 10

describe('readPicks', () => {
  // Scene: the player picked Tackle in a single, where the game asks for no target.
  it('reads a move by its number, with no target', () => {
    expect(readPicks(NUMBERS, ADAPTER, answer(fight(33, 9)))).toEqual([{ kind: 'move', move: 33 }])
  })

  // Scene: the player picked the party list's third Pokémon.
  it('reads a switch by the slot in the party order of now and the place it fills', () => {
    const picks = readPicks(NUMBERS, ADAPTER, answer(change(2, 0)))
    expect(picks).toEqual([{ kind: 'switch', slot: 2, place: 0 }])
  })

  // Scene: in a double the left Pokémon aims Tackle at a foe, and the right one leaves for the
  // party's fourth (#199).
  it('reads an action for each Pokémon of a double, the target by its battle position', () => {
    expect(readPicks(NUMBERS, ADAPTER, answer(fight(33, 3), change(3, 1)))).toEqual([
      { kind: 'move', move: 33, target: 3 },
      { kind: 'switch', slot: 3, place: 1 },
    ])
  })

  // Scene: Earthquake beside Protect. The game shows whom each one reaches and the player confirms,
  // but neither names a target.
  it('reads no target from a move that chooses none', () => {
    expect(readPicks(NUMBERS, ADAPTER, answer(fight(89, 9), fight(182, 9)))).toEqual([
      { kind: 'move', move: 89 },
      { kind: 'move', move: 182 },
    ])
  })

  // Scene: the double's left Pokémon lies fainted with nobody left to send; the game asks for the
  // right one alone and leaves the left one's action empty.
  it('reads no pick from the empty action of a fainted Pokémon', () => {
    expect(readPicks(NUMBERS, ADAPTER, answer(action(6), fight(33, 1)))).toEqual([
      { kind: 'none' },
      { kind: 'move', move: 33, target: 1 },
    ])
  })

  // Scene: BattleClient_SetAutoChangeActions or BattleClient_SetSelectedChangeActions found
  // nobody to send and answered with size 0 over old bytes. A forced list that finds nobody
  // answers one whole action instead.
  it('reads no action from an answer of no size', () => {
    expect(readPicks(NUMBERS, ADAPTER, answer())).toEqual([])
  })

  // Scene: the party list found nobody to send and the client marked its switch deplete.
  it('reads no pick from a switch the client marks deplete', () => {
    const word = change(2, 0) + 1 * 2 ** 24
    expect(readPicks(NUMBERS, ADAPTER, answer(word))).toEqual([{ kind: 'none' }])
  })

  // Scene: the player opened the bag or ran, which Showdown's battle has no answer for (#177).
  it('gives an action that is neither a move nor a switch by its name', () => {
    const read = (kind: number) => readPicks(NUMBERS, ADAPTER, answer(action(kind)))
    expect(read(9)).toEqual([{ kind: 'other', action: 'BATTLE_ACTION_ITEM' }])
    expect(read(12)).toEqual([{ kind: 'other', action: 'BATTLE_ACTION_ESCAPE' }])
    expect(read(29)).toEqual([{ kind: 'other' }])
  })

  it('throws by name on a field the layout lacks', () => {
    const { change: layout } = NUMBERS.action.layouts
    const fields = Object.fromEntries(
      Object.entries(layout.fields).filter(([name]) => name !== 'deplete'),
    )
    const lacking = {
      ...NUMBERS.action,
      layouts: { ...NUMBERS.action.layouts, change: { ...layout, fields } },
    }
    const read = () => readPicks({ ...NUMBERS, action: lacking }, ADAPTER, answer(change(2, 0)))
    expect(read).toThrow('bw2.json lays out no deplete')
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
    expect(answerAt(NUMBERS, ADAPTER, answer(0))).toBe(ACTIONS)
    expect(answerAt(NUMBERS, ADAPTER, answer())).toBeUndefined()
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
