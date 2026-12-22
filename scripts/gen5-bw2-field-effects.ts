// The field effects that last turns (#202), from pokebw2 at its pin: Trick Room, Gravity, Wonder
// Room and Magic Room. Each move's handler pushes BTL_HANDLER_ADD_FIELD_EFFECT with the effect's
// number and a condition of turns, and the server puts SC_OP_ADD_FIELD_EFFECT with both
// (ServerControl_FieldEffectCore), and SC_OP_ADD_FIELD_EFFECT_DEPEND_MON for a second user of a
// field effect that hangs on its users, as Imprison does (#226); the effect's end puts
// SC_OP_REMOVE_FIELD_EFFECT with the number (ServerControl_FieldEffectEnd). The handlers hold the
// number as a literal, which the reader holds to the header's name, and the turns as
// SetConditionTurns' argument. The errors name the handler and the shape the reader expected, never
// a number of pokebw2.
import type { FieldEffectNumbers } from '../src/gen5/bw2-flow-numbers.ts'
import { defineValue } from './gen5-bw2-c.ts'
import { conditionOf, conditionType } from './gen5-bw2-effects.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText, literalOf } from './gen5-bw2-flow.ts'

/** The texts the reader parses by role, all under the generator's roles already. */
export type FieldEffectInput = Record<
  'pokeparamH' | 'battleH' | 'conditionC' | 'flowC' | 'movesC',
  string
>

/** Each effect by our name: the move's handler and the header's name of its number. */
const EFFECTS = {
  trickRoom: ['HandlerTrickRoom', 'FIELD_CONDITION_TRICK_ROOM'],
  gravity: ['HandlerGravity', 'FIELD_CONDITION_GRAVITY'],
  wonderRoom: ['HandlerWonderRoom', 'FIELD_CONDITION_WONDER_ROOM'],
  magicRoom: ['HandlerMagicRoom', 'FIELD_CONDITION_MAGIC_ROOM'],
} as const satisfies Record<keyof FieldEffectNumbers, readonly [string, string]>

const MAKER = 'SetConditionTurns'

/** Throws unless the maker builds a condition of turns from its argument. */
function checkMaker(conditionC: string): void {
  const body = bodyText(conditionC, MAKER)
  const parts = [
    'condition.common.type = BTL_CONDITION_TYPE_TURNS;',
    'condition.common.turns = turns;',
  ]
  if (!parts.every((part) => body.includes(part))) throw bw2Error(`${MAKER}: no condition of turns`)
}

/** Throws unless the server puts the effect and the raw value, and removes by the effect. */
function checkCommands(flowC: string): void {
  const core = 'ServerControl_FieldEffectCore'
  const add = 'BtlServerCmdQueue_Put(flow->queue, SC_OP_ADD_FIELD_EFFECT, (u8)effect, value.raw);'
  if (!bodyText(flowC, core).includes(add)) {
    throw bw2Error(`${core}: no effect and raw value in its command`)
  }
  const depend =
    'BtlServerCmdQueue_Put(flow->queue, SC_OP_ADD_FIELD_EFFECT_DEPEND_MON, (u8)effect, monId);'
  if (!bodyText(flowC, core).includes(depend)) {
    throw bw2Error(`${core}: no effect and mon ID in its command for a second user`)
  }
  const end = 'ServerControl_FieldEffectEnd'
  const remove = 'BtlServerCmdQueue_Put(flow->queue, SC_OP_REMOVE_FIELD_EFFECT, (u8)effect);'
  if (!bodyText(flowC, end).includes(remove)) throw bw2Error(`${end}: no effect in its command`)
}

/** The effect of a handler: every `->effect = <literal>;` of it names the header's number. */
export function effectOf(movesC: string, handler: string, name: string, battleH: string): number {
  const body = bodyText(movesC, handler)
  const found = [...body.matchAll(/->effect = ([^;]+);/g)].map(([, one = '']) => one)
  const value = defineValue(battleH, name)
  if (found.length === 0 || !found.every((one) => literalOf(one, handler, 'effect') === value)) {
    throw bw2Error(`${handler}: its effect is not ${name}`)
  }
  return value
}

/** The turns of a handler's one condition of turns. */
function turnsOf(movesC: string, handler: string): number {
  const found = [...bodyText(movesC, handler).matchAll(/->value = SetConditionTurns\(([^)]+)\);/g)]
  if (found.length !== 1) throw bw2Error(`${handler}: no one turns`)
  return literalOf(found[0]?.[1] ?? '', handler, 'turns')
}

/** Each field effect's number and the raw value of its condition. */
export function fieldEffects(input: FieldEffectInput): FieldEffectNumbers {
  checkMaker(input.conditionC)
  checkCommands(input.flowC)
  const type = conditionType(input.pokeparamH)('TURNS')
  const condition = conditionOf(input.pokeparamH)
  const read = ([handler, name]: readonly [string, string]) => ({
    effect: effectOf(input.movesC, handler, name, input.battleH),
    value: condition(type, turnsOf(input.movesC, handler), `the turns of ${handler}`),
  })
  return {
    trickRoom: read(EFFECTS.trickRoom),
    gravity: read(EFFECTS.gravity),
    wonderRoom: read(EFFECTS.wonderRoom),
    magicRoom: read(EFFECTS.magicRoom),
  }
}
