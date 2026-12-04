import { describe, expect, it } from 'vitest'

import { EFFECTS_INPUT } from './gen5-bw2-effects.fixtures'
import { HANDLER_INPUT } from './gen5-bw2-handlers.fixtures'
import { batonPassFlag, dragEffects, selfSwitchEffects, switchNumbers } from './gen5-bw2-switch'

const { itemsC, movesC } = HANDLER_INPUT
const { posH } = EFFECTS_INPUT

// Scene: Scizor's U-turn hits, then Scizor goes back and U-turn's effect plays at its place; Volt
// Switch plays its own (#142).
describe('selfSwitchEffects', () => {
  it("reads U-turn's and Volt Switch's effects from HandlerUturn by the move", () => {
    expect(selfSwitchEffects(movesC, posH)).toEqual({
      MOVE_U_TURN: 0x2b1,
      MOVE_VOLT_SWITCH: 0x2b6,
    })
  })

  it('refuses a HandlerUturn whose effect names a second position', () => {
    const odd = movesC.replace('effect->pos2 = 9;', 'effect->pos2 = 1;')
    expect(() => selfSwitchEffects(odd, posH)).toThrow(
      new Error('HandlerUturn: the effect names a second position'),
    )
    const named = movesC.replace('effect->pos2 = 9;', 'effect->pos2 = BTL_POS_NONE;')
    expect(selfSwitchEffects(named, posH).MOVE_U_TURN).toBe(0x2b1)
  })

  it('refuses a HandlerUturn with no second position', () => {
    const odd = movesC.replace('effect->pos2 = 9;', '')
    expect(() => selfSwitchEffects(odd, posH)).toThrow(
      new Error('HandlerUturn sets the second position (->pos2 = …;) not exactly once'),
    )
  })
})

// Scene: Dragon Tail and Circle Throw drag the target out, each with its own effect (#142).
describe('dragEffects', () => {
  it("reads Dragon Tail's and Circle Throw's effects from HandlerCircleThrow", () => {
    expect(dragEffects(movesC)).toEqual({ MOVE_CIRCLE_THROW: 0x2c2, MOVE_DRAGON_TAIL: 0x2bd })
  })

  it('refuses a handler with no effect picked by the move', () => {
    const odd = movesC.replace('== MOVE_CIRCLE_THROW ? 0x2c2 : 0x2bd', '')
    expect(() => dragEffects(odd)).toThrow(
      new Error(
        'HandlerCircleThrow: no one effect by BattleEventItem_GetSubID(item) == MOVE_* ? … : …',
      ),
    )
  })

  it('refuses a handler that serves a third move', () => {
    const odd = movesC.replace(
      '{ MOVE_PROTECT, EventAddProtect }',
      '{ MOVE_PROTECT, EventAddCircleThrow }',
    )
    expect(() => dragEffects(odd)).toThrow(
      new Error('HandlerCircleThrow serves not two moves of sMoveEventAddTable'),
    )
  })

  it('refuses a ternary on a move the handler does not serve', () => {
    const odd = movesC.replace('== MOVE_CIRCLE_THROW ?', '== MOVE_PROTECT ?')
    expect(() => dragEffects(odd)).toThrow(
      new Error("HandlerCircleThrow's effect names MOVE_PROTECT, no move it serves"),
    )
  })

  it('refuses an adder that returns its table by no name', () => {
    const odd = movesC.replace('return sCircleThrowHandlers;', 'return NULL;')
    expect(() => dragEffects(odd)).toThrow(
      new Error('HandlerCircleThrow serves not two moves of sMoveEventAddTable'),
    )
  })

  it('names a move table it cannot find', () => {
    const odd = movesC.replace('sMoveEventAddTable[]', 'sOtherTable[]')
    expect(() => dragEffects(odd)).toThrow(
      new Error('no table sMoveEventAddTable[] = { ... } in the source'),
    )
  })
})

// Scene: Scizor's Baton Pass sets the Baton Pass flag on Scizor before the recall (#142, D4).
describe('batonPassFlag', () => {
  it("reads Baton Pass's flag from HandlerBatonPass", () => {
    expect(batonPassFlag(movesC)).toBe(0x13)
  })

  it('refuses a flag that is no literal', () => {
    const odd = movesC.replace('flag->flag = 0x13;', 'flag->flag = FLAG;')
    expect(() => batonPassFlag(odd)).toThrow(
      new Error('HandlerBatonPass: the flag is no number literal'),
    )
  })
})

// Scene: the generator keeps the three under the flow's key.
describe('switchNumbers', () => {
  it('gives the effects of both handlers and the flag', () => {
    expect(switchNumbers({ itemsC, movesC, posH })).toEqual({
      selfSwitchEffects: { MOVE_U_TURN: 0x2b1, MOVE_VOLT_SWITCH: 0x2b6 },
      dragEffects: { MOVE_CIRCLE_THROW: 0x2c2, MOVE_DRAGON_TAIL: 0x2bd },
      batonPassFlag: 0x13,
    })
  })

  // Scene: the backend plays Red Card's drag with Dragon Tail's effect (#159), so a pin that gives
  // HandlerRedCard an effect of its own stops the generator.
  it("refuses a Red Card whose effect is not Dragon Tail's", () => {
    const odd = itemsC.replace('->effect = 0x2bd;', '->effect = 0x2c2;')
    expect(() => switchNumbers({ itemsC: odd, movesC, posH })).toThrow(
      new Error("HandlerRedCard's effect is not the drag effect of MOVE_DRAGON_TAIL"),
    )
  })
})
