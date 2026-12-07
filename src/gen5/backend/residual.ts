// The server's sequences of the conditions that hurt or heal at a turn's end (#162): Leech Seed as
// it is sown and as it saps, Wish as it comes true, and Wrap as it binds, hurts and lets go. Each
// stands in the order pokebw2's src/battle/btl_server_flow.c, src/battle/handler/move_handlers.c,
// src/battle/handler/pos_handlers.c and src/battle/handler/condition_effects.c put it into the
// queue. A condition that ends with its turns says its line alone: the client counts its own turns
// down. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace } from './battle-state.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import {
  battleConstant,
  type EffectScene,
  message,
  recoverHp,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { causeId, conditionCauseId, constantMatches, effectId, gen5Move } from './names.ts'
import type { EventOf } from './rules.ts'

/** The binding moves whose start has a line of ours, by @pkmn's Gen 5 move ID, with
 * HandlerBindTextSet's line for each. */
const BINDING_MOVES: Readonly<Record<string, typeof LINES.wrapped>> = { wrap: LINES.wrapped }

/** SC_OP_SET_CONDITION of the condition `name` on `who` with `value`. */
const setCondition = (scene: EffectScene, who: InPlace, name: string, value: number) => ({
  command: 'SC_OP_SET_CONDITION',
  args: [who.monId, battleConstant(scene, name), value],
})

/** The user of the move that opens the event's action, in place. */
function moveUser({ action, state }: EffectScene): InPlace | undefined {
  const [first] = action
  return first?.kind === 'move' ? state.inPlace(first.user) : undefined
}

/** Leech Seed sown (ServerControl_MoveConditionCore): SC_OP_SET_CONDITION with the seeder's
 * position (HandlerLeechSeed), then GetConditionAddMessage's line. */
function seeded(scene: EffectScene, event: EventOf<'effectStart'>) {
  const who = scene.state.inPlace(event.who)
  const seeder = moveUser(scene)
  if (causeId('move', event.effect) !== 'leechseed' || who === undefined || !seeder) {
    return undefined
  }
  const { base, perPos } = scene.numbers.effects.moveConditions.seeder
  return [
    setCondition(scene, who, 'CONDITION_LEECH_SEED', base + perPos * seeder.pos),
    message(scene, LINES.seeded, [who.monId]),
  ]
}

/** ConditionEndTurnLeechSeed's damage through BattleHandler_Damage: the effect between the
 * seeder's position and the seeded Pokémon's, ServerControl_SimpleDamageCore's HP and gauge, then
 * the line. */
function sapped(scene: EffectScene, event: EventOf<'damage'>) {
  const who = scene.state.inPlace(event.who)
  const seeder = event.source && scene.state.inPlace(event.source)
  if (conditionCauseId(event.cause) !== 'leechseed' || who === undefined || !seeder) {
    return undefined
  }
  const effect = scene.numbers.effects.moveConditions.leechSeedEffect
  return [
    { command: 'SC_EFFECT_BETWEEN_POS', args: [seeder.pos, who.pos, effect] },
    ...simpleHp(scene, event.who, event.hp, who.monId),
    message(scene, LINES.sapped, [who.monId]),
  ]
}

/** The drain that follows the sapping (BattleHandler_Drain): ServerControl_DrainCore heals the
 * seeder with ServerControl_RecoverHPCore's effect, HP and gauge, and no line of its own. */
function drained(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  const before = scene.events[scene.at - 1]
  const sap = before?.kind === 'damage' && conditionCauseId(before.cause) === 'leechseed'
  if (event.silent !== true || event.cause !== undefined || who === undefined) return undefined
  return sap && sameRef(event.who, before.source)
    ? recoverHp(scene, event.who, event.hp, who)
    : undefined
}

/** HandlerPosWish through BattleHandler_RecoverHP: ServerControl_RecoverHPCore's effect, HP and
 * gauge at the Pokémon in the position, then the line that names the wisher. */
function wish(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  if (causeId('move', event.cause) !== 'wish' || who === undefined || !event.wisher) {
    return undefined
  }
  const wisher = scene.state.monIdOf(event.wisher)
  return [
    ...recoverHp(scene, event.who, event.hp, who),
    message(scene, LINES.wishCameTrue, [wisher]),
  ]
}

/** The binding move a cause or an effect names, with its number, when its start has a line of
 * ours. */
function bindingMove(name: string | undefined) {
  const id = effectId('move', name)
  const start = id === undefined ? undefined : BINDING_MOVES[id]
  return name === undefined || start === undefined
    ? undefined
    : { name, num: gen5Move(name), start }
}

/** A binding move's hold (ServerControl_MoveConditionCore): SC_OP_SET_CONDITION with the binder's
 * mon ID and the move (HandlerBind), then HandlerBindTextSet's line with the held and the binder. */
function bound(scene: EffectScene, event: EventOf<'effectStart'>) {
  const move = event.effect.kind === 'move' ? bindingMove(event.effect.name) : undefined
  const who = scene.state.inPlace(event.who)
  const binder = event.source && scene.state.inPlace(event.source)
  if (move === undefined || who === undefined || !binder) return undefined
  const { base, perMon, perMove } = scene.numbers.effects.moveConditions.binder
  const value = base + perMon * binder.monId + perMove * move.num
  return [
    setCondition(scene, who, 'CONDITION_BIND', value),
    message(scene, move.start, [who.monId, binder.monId]),
  ]
}

/** ConditionEndTurnBind's damage through BattleHandler_Damage: the move's effect at the held
 * Pokémon, ServerControl_SimpleDamageCore's HP and gauge, then the line with the move. */
function squeezed(scene: EffectScene, event: EventOf<'damage'>) {
  const move = event.cause?.kind === 'move' ? bindingMove(event.cause.name) : undefined
  const who = scene.state.inPlace(event.who)
  if (move === undefined || who === undefined) return undefined
  const effects = Object.entries(scene.numbers.effects.moveConditions.bindEffects)
  const effect = effects.find(([constant]) => constantMatches(constant, move.name))?.[1]
  if (effect === undefined) throw new Error(`bw2.json has no effect of ${move.name}'s damage`)
  return [
    { command: 'SC_EFFECT_BY_POS', args: [who.pos, effect] },
    ...simpleHp(scene, event.who, event.hp, who.monId),
    message(scene, LINES.hurtByBind, [who.monId, move.num]),
  ]
}

/** The hold's end at a turn's end (ConditionCured): Condition_SetCureMessage's line with the
 * move. */
function freed(scene: EffectScene, event: EventOf<'effectEnd'>): ServerCommand[] | undefined {
  const move = event.effect.kind === undefined ? bindingMove(event.effect.name) : undefined
  const who = scene.state.inPlace(event.who)
  if (move === undefined || who === undefined || event.silent === true) return undefined
  return [message(scene, LINES.freedFromBind, [who.monId, move.num])]
}

/** The sequences of the conditions that act at a turn's end, by the kind of event they write. */
export const RESIDUAL_SEQUENCES = {
  effectStart: (scene, event) => seeded(scene, event) ?? bound(scene, event),
  damage: (scene, event) => sapped(scene, event) ?? squeezed(scene, event),
  heal: (scene, event) => drained(scene, event) ?? wish(scene, event),
  effectEnd: freed,
} as const satisfies Sequences
