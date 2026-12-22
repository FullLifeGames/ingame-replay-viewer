// The cross-check of the lines of a double (src/gen5/backend/doubles-lines.ts, #167) against the
// invented C of the flow's fixture; beside scripts/gen5-bw2-lines.test.ts, which passed the file
// ceiling with them.
import { describe, expect, it } from 'vitest'

import { GEN5_DOUBLES_LINES } from '../src/gen5/backend/doubles-lines'
import { FLOW_INPUT } from './gen5-bw2-flow.fixtures'
import { checkLineSources, putIds } from './gen5-bw2-lines'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures'
import { textNumbers } from './gen5-bw2-text'

// Scene: a spread move's hit on two Pokémon names them in set lines, and Helping Hand names its
// user and the ally (#167); a pin that moves one fails the generator by its label.
describe('checkLineSources on the doubles lines', () => {
  const text = textNumbers(TEXT_INPUT)

  it('passes when every label is what its function puts', () => {
    expect(() => {
      checkLineSources(FLOW_INPUT, text, GEN5_DOUBLES_LINES)
    }).not.toThrow()
  })

  it.each([
    ['superEffectiveOn2', 'ItsSuperEffective_2', 'ServerDisplay_EffectivenessMessageMulti'],
    ['notVeryEffectiveOn1', 'ItsNotVeryEffective', 'ServerDisplay_EffectivenessMessageMulti'],
    ['criticalOn', 'CriticalHit', 'ServerDisplay_CriticalHitMessage'],
    ['readyHelp', 'ReadyHelp', 'HandlerHelpingHandReady'],
    ['switchedPlaces', 'SwitchedPlaces', 'HandlerAllySwitch'],
    ['wideGuardBlocked', 'WideGuardProtected', 'HandlerSideWideGuard'],
    ['quickGuardBlocked', 'QuickGuardProtected', 'HandlerSideQuickGuard'],
    ['drewAttack', 'TookAttack', 'HandlerLightningRodStart'],
    ['telepathy', 'AvoidsAttacksByIts', 'HandlerTelepathy'],
  ] as const)('names %s (%s) when %s puts another line', (name, end, fn) => {
    const line = GEN5_DOUBLES_LINES[name]
    expect(line.label).toBe(`Bank0018_Text_${end}`)
    const moved = { ...text, set: { ...text.set, [line.label]: 5 } }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, { [name]: line })
    }).toThrow(new Error(`${line.label} is not what ${fn} puts`))
  })

  it('refuses a message shifted by what is no literal', () => {
    const { source } = GEN5_DOUBLES_LINES.drewAttack
    const abilitiesC = FLOW_INPUT.abilitiesC.replace('19 << 3', '19 << BITS')
    expect(() => putIds({ ...FLOW_INPUT, abilitiesC }, source)).toThrow(
      new Error('HandlerLightningRodStart: the message of a set string is no number literal'),
    )
  })
})
