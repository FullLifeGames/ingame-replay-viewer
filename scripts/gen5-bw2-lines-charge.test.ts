// The cross-check of the lines of a two-turn move's charge (src/gen5/backend/charge-lines.ts, #225)
// against the invented C of the flow's and the handlers' fixtures.
import { describe, expect, it } from 'vitest'

import { GEN5_CHARGE_LINES } from '../src/gen5/backend/charge-lines'
import { FLOW_INPUT } from './gen5-bw2-flow.fixtures'
import { checkLineSources } from './gen5-bw2-lines'
import { textNumbers } from './gen5-bw2-text'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures'

// Scene: a two-turn move's handler puts its line as the move charges, and Sky Drop's release and
// Gravity's check put theirs; a pin that moves one fails the generator by its label.
describe('checkLineSources on the charge lines', () => {
  const text = textNumbers(TEXT_INPUT)

  it('passes when every label is what its function puts', () => {
    expect(() => {
      checkLineSources(FLOW_INPUT, text, GEN5_CHARGE_LINES)
    }).not.toThrow()
  })

  it.each([
    ['flewUp', 'FlewUpHigh', 'HandlerFly'],
    ['burrowed', 'BurrowedItsWayUnder', 'HandlerDig'],
    ['hidUnderwater', 'HidUnderwater', 'HandlerDive'],
    ['sprangUp', 'SprangUp', 'HandlerBounce'],
    ['vanished', 'VanishedInstantly', 'HandlerShadowForce'],
    ['whippedUp', 'WhippedUpWhirlwind', 'HandlerRazorWindCharge'],
    ['harshLight', 'BecameCloakedHarshLight', 'HandlerSkyAttack'],
    ['tuckedHead', 'TuckedItsHead', 'HandlerSkullBash'],
    ['freezingLight', 'BecameCloakedFreezingLight', 'HandlerFreezeShock'],
    ['freezingAir', 'BecameCloakedFreezingAir', 'HandlerFreezeShock'],
    ['tookIntoSky', 'TookIntoSky', 'HandlerSkyDropGrab'],
    ['freedFromSkyDrop', 'FreedFromSkyDrop', 'ServerControl_SkyDropCheckRelease'],
    ['grounded', 'CouldntStayAirborneBecause', 'BattleHandler_GravityCheck'],
  ] as const)('names %s (%s) when %s puts another line', (name, end, fn) => {
    const line = GEN5_CHARGE_LINES[name]
    expect(line.label).toBe(`Bank0018_Text_${end}`)
    const moved = { ...text, set: { ...text.set, [line.label]: 5 } }
    expect(() => {
      checkLineSources(FLOW_INPUT, moved, { [name]: line })
    }).toThrow(new Error(`${line.label} is not what ${fn} puts`))
  })
})
