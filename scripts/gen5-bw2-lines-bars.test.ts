// The cross-check of the lines of the menu's bars (src/gen5/backend/bar-lines.ts, #226) against the
// invented C of the flow's, the handlers' and the conditions' fixtures.
import { describe, expect, it } from 'vitest'

import { GEN5_BAR_LINES } from '../src/gen5/backend/bar-lines'
import { FLOW_INPUT } from './gen5-bw2-flow.fixtures'
import { checkLineSources } from './gen5-bw2-lines'
import { textNumbers } from './gen5-bw2-text'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures'

// Scene: the server says the start and the end of each condition that the menu bars, and why a move
// is barred; a pin that moves one fails the generator by its label.
describe('checkLineSources on the bar lines', () => {
  const text = textNumbers(TEXT_INPUT)

  it('passes when every label is what its function puts', () => {
    expect(() => {
      checkLineSources(FLOW_INPUT, text, GEN5_BAR_LINES)
    }).not.toThrow()
  })

  it.each([
    ['tormented', 'SubjectedTorment', 'GetConditionAddMessage'],
    ['tormentEnded', 'STormentWoreOff', 'sConditionCureMessages'],
    ['disabled', 'SDisabled', 'GetConditionAddMessage'],
    ['disableEnded', 'NoLongerDisabled', 'sConditionCureMessages'],
    ['healBlocked', 'PreventedFromHealing', 'GetConditionAddMessage'],
    ['healBlockEnded', 'SHealBlockWore', 'sConditionCureMessages'],
    ['sealed', 'SealedOpponentsMoveS', 'HandlerImprison'],
    ['disableStops', 'SDisabled_2', 'ServerDisplay_MoveFailMessage'],
    ['healBlockStops', 'CantUseBecauseHeal', 'ServerDisplay_MoveFailMessage'],
    ['sealedStops', 'CantUseSealed', 'ServerDisplay_MoveFailMessage'],
    ['gravityStops', 'CantUseBecauseGravity', 'ServerDisplay_MoveFailMessage'],
  ] as const)('names %s (%s) when %s puts another line', (name, end, fn) => {
    const line = GEN5_BAR_LINES[name]
    expect(line.label).toBe(`Bank0018_Text_${end}`)
    const moved = { ...text, set: { ...text.set, [line.label]: 5 } }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, { [name]: line })
    }).toThrow(new Error(`${line.label} is not what ${fn} puts`))
  })
})
