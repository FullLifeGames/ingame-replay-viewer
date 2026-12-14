// The server's sequences of the field effects that last turns (#202): Trick Room, Gravity, Wonder
// Room and Magic Room. The move's handler pushes BTL_HANDLER_ADD_FIELD_EFFECT and
// BattleHandler_AddFieldEffect runs ServerControl_FieldEffectCore, which puts
// SC_OP_ADD_FIELD_EFFECT with the effect and the condition's raw value, then sets the handler's
// line: Trick Room's with its user, the others' standard. The effect's end,
// ServerControl_FieldEffectEnd, puts the standard line and SC_OP_REMOVE_FIELD_EFFECT with the
// effect, whether the turns ran out or a second use removed it. The held client counts no turns
// of the effect (weather's D5), so the writer sends no field turn check. A terrain is a Generation
// 6 effect and stays unplayed. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { FieldEffectNumbers } from '../bw2-flow-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { type EffectScene, message, type Sequences } from './effect-scene.ts'
import type { Gen5Line } from './lines.ts'
import { effectId } from './names.ts'
import type { EventOf } from './rules.ts'

/** A field effect's number in bw2.json, its start line and end line, and whether the start line
 * names the Pokémon that used the move. */
interface FieldEffect {
  readonly numbers: keyof FieldEffectNumbers
  readonly set: Gen5Line
  readonly end: Gen5Line
  readonly names?: true
}

/** The field effects the backend plays, by @pkmn's ID of the move that sets each. */
export const FIELD_EFFECTS: Readonly<Record<string, FieldEffect>> = {
  trickroom: {
    numbers: 'trickRoom',
    set: LINES.trickRoomSet,
    end: LINES.trickRoomEnd,
    names: true,
  },
  gravity: { numbers: 'gravity', set: LINES.gravitySet, end: LINES.gravityEnd },
  wonderroom: { numbers: 'wonderRoom', set: LINES.wonderRoomSet, end: LINES.wonderRoomEnd },
  magicroom: { numbers: 'magicRoom', set: LINES.magicRoomSet, end: LINES.magicRoomEnd },
}

/** The field effect that the line of `event` starts or ends, and undefined for a terrain. */
export const fieldEffectOf = (event: EventOf<'fieldStart' | 'fieldEnd'>) =>
  FIELD_EFFECTS[effectId('move', event.condition.name) ?? '']

/** ServerControl_FieldEffectCore's SC_OP_ADD_FIELD_EFFECT, then the handler's line. */
function fieldStart(scene: EffectScene, event: EventOf<'fieldStart'>): ServerCommand[] | undefined {
  const effect = fieldEffectOf(event)
  const user = event.source && scene.state.inPlace(event.source)
  if (effect === undefined || (effect.names && user === undefined)) return undefined
  const { effect: number, value } = scene.numbers.effects.fieldEffects[effect.numbers]
  return [
    { command: 'SC_OP_ADD_FIELD_EFFECT', args: [number, value] },
    message(scene, effect.set, effect.names && user ? [user.monId] : []),
  ]
}

/** ServerControl_FieldEffectEnd: the standard line, then SC_OP_REMOVE_FIELD_EFFECT. */
function fieldEnd(scene: EffectScene, event: EventOf<'fieldEnd'>): ServerCommand[] | undefined {
  const effect = fieldEffectOf(event)
  if (effect === undefined) return undefined
  const { effect: number } = scene.numbers.effects.fieldEffects[effect.numbers]
  return [message(scene, effect.end, []), { command: 'SC_OP_REMOVE_FIELD_EFFECT', args: [number] }]
}

/** The field effects' sequences by the kind of event they write. */
export const FIELD_EFFECT_SEQUENCES = { fieldStart, fieldEnd } as const satisfies Sequences
