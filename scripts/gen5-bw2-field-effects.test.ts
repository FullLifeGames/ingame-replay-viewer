import { describe, expect, it } from 'vitest'

import { fieldEffects, type FieldEffectInput } from './gen5-bw2-field-effects'
import { FIELD_EFFECT_INPUT as INPUT } from './gen5-bw2-field-effects.fixtures'

/** The reader's error on INPUT with `from` of one source as `to`. */
function refused(role: keyof FieldEffectInput, from: string, to: string) {
  const changed = INPUT[role].replace(from, to)
  expect(changed).not.toBe(INPUT[role])
  return expect(() => fieldEffects({ ...INPUT, [role]: changed }))
}

/** A condition of turns in the invented layout: the type above the turns. */
const turns = (count: number) => (4 << 10) | (count << 2)

// Scene: Trick Room, Gravity, Wonder Room and Magic Room each add a field effect that lasts turns
// of their own (#202). The server puts the effect's number and the condition's raw value; the
// reader takes both from the handlers by name and holds each to the header's name.
describe('fieldEffects', () => {
  it('reads the effect and the value of each room and Gravity from the invented sources', () => {
    expect(fieldEffects(INPUT)).toEqual({
      trickRoom: { effect: 21, value: turns(3) },
      gravity: { effect: 22, value: turns(4) },
      wonderRoom: { effect: 23, value: turns(6) },
      magicRoom: { effect: 24, value: turns(7) },
    })
  })

  it('refuses a handler whose effect is not the header’s name', () => {
    refused('battleH', 'GRAVITY 22', 'GRAVITY 25').toThrow(
      new Error('HandlerGravity: its effect is not FIELD_CONDITION_GRAVITY'),
    )
  })

  it('refuses a handler whose add and remove name two effects', () => {
    refused('movesC', 'remove->effect = 21', 'remove->effect = 22').toThrow(
      new Error('HandlerTrickRoom: its effect is not FIELD_CONDITION_TRICK_ROOM'),
    )
  })

  it('refuses a handler whose turns are no one literal', () => {
    refused('movesC', 'SetConditionTurns(4)', 'SetConditionTurns(turns)').toThrow(
      new Error('HandlerGravity: the turns is no number literal'),
    )
  })

  it('refuses a handler with no turns of its own', () => {
    refused('movesC', 'param->value = SetConditionTurns(6);', 'param->value = other;').toThrow(
      new Error('HandlerWonderRoom: no one turns'),
    )
  })

  it('refuses a maker that builds no condition of turns', () => {
    refused('conditionC', 'BTL_CONDITION_TYPE_TURNS', 'BTL_CONDITION_TYPE_PERMANENT').toThrow(
      new Error('SetConditionTurns: no condition of turns'),
    )
  })

  it('refuses a flow that puts the effect another way', () => {
    refused('flowC', '(u8)effect, value.raw', 'value.raw, (u8)effect').toThrow(
      new Error('ServerControl_FieldEffectCore: no effect and raw value in its command'),
    )
    refused(
      'flowC',
      'SC_OP_REMOVE_FIELD_EFFECT, (u8)effect',
      'SC_OP_REMOVE_FIELD_EFFECT, 1',
    ).toThrow(new Error('ServerControl_FieldEffectEnd: no effect in its command'))
  })

  it('refuses a server that puts no command for a second user of a field effect', () => {
    refused('flowC', 'ADD_FIELD_EFFECT_DEPEND_MON', 'ADD_FIELD_EFFECT_OTHER').toThrow(
      new Error(
        'ServerControl_FieldEffectCore: no effect and mon ID in its command for a second user',
      ),
    )
  })
})
