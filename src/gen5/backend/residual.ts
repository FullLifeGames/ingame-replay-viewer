// The server's sequences of the conditions that hurt or heal at a turn's end (#162): Leech Seed as
// it is sown and as it saps, Wish as it comes true, and a binding move as it binds, hurts and lets
// go, and Leech Seed's end by Rapid Spin. Each stands in the order pokebw2's
// src/battle/btl_server_flow.c, src/battle/handler/move_handlers.c,
// src/battle/handler/pos_handlers.c and src/battle/handler/condition_effects.c put it into the
// queue. An end takes the server's cure before its line unless the check of the same turn's end
// clears the client's count (turn-check.ts, #202). Pure: every number of the game comes in from
// build/gen5/bw2.json.
import type { ServerCommand } from '../server-cmd.ts'
import { bindingMove, boundBy, freedOf } from './binding.ts'
import { moveUser } from './conditions.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import {
  battleConstant,
  conditionOp,
  type EffectScene,
  message,
  recoverHp,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { causeId, conditionCauseId, constantMatches, effectId, gen5Move } from './names.ts'
import type { EventOf } from './rules.ts'
import { cureBeforeEnd } from './turn-check.ts'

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
    conditionOp(scene, who.monId, 'CONDITION_LEECH_SEED', base + perPos * seeder.pos),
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

/** A binding move's hold (ServerControl_MoveConditionCore): SC_OP_SET_CONDITION with the binder's
 * mon ID and the move (HandlerBind), then HandlerBindTextSet's line with the held and the binder. */
function bound(scene: EffectScene, event: EventOf<'effectStart'>) {
  const move = boundBy(event)
  const who = scene.state.inPlace(event.who)
  const binder = event.source && scene.state.inPlace(event.source)
  if (move === undefined || who === undefined || !binder) return undefined
  const { base, perMon, perMove } = scene.numbers.effects.moveConditions.binder
  const value = base + perMon * binder.monId + perMove * move.num
  return [
    conditionOp(scene, who.monId, 'CONDITION_BIND', value),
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

/** Leech Seed's end by Rapid Spin (HandlerRapidSpin cures the condition through
 * BattleHandler_CureCondition): SC_OP_CURE_MOVE_CONDITION, then Condition_SetCureMessage's line
 * with Leech Seed as the move. The client counts no turns of it, so the cure always goes out. */
function seedFreed(scene: EffectScene, event: EventOf<'effectEnd'>) {
  const who = scene.state.inPlace(event.who)
  if (effectId('move', event.effect.name) !== 'leechseed' || event.effect.kind !== undefined) {
    return undefined
  }
  if (who === undefined || event.silent === true) return undefined
  return [
    {
      command: 'SC_OP_CURE_MOVE_CONDITION',
      args: [who.monId, battleConstant(scene, 'CONDITION_LEECH_SEED')],
    },
    message(scene, LINES.freedFromBind, [who.monId, gen5Move('Leech Seed')]),
  ]
}

/** The hold's end (ConditionCured): Condition_SetCureMessage's line with the move, after the cure
 * where the turn's check does not clear the count. Showdown lets a hold go in silence once its
 * binder left or fainted, which the clear at the binder's own event played (traps.ts); a hold that
 * stands there still is cured. A silent end with no cure due writes nothing, and the event is
 * listed as unplayed, as the silent ends of Encore and Taunt are (conditions.ts). */
function freed(scene: EffectScene, event: EventOf<'effectEnd'>): ServerCommand[] | undefined {
  const move = freedOf(event)
  const who = scene.state.inPlace(event.who)
  if (move === undefined || who === undefined) return undefined
  const cure = cureBeforeEnd(scene, who.monId, 'CONDITION_BIND')
  if (event.silent === true) return cure.length > 0 ? cure : undefined
  return [...cure, message(scene, LINES.freedFromBind, [who.monId, move.num])]
}

/** The sequences of the conditions that act at a turn's end, by the kind of event they write. */
export const RESIDUAL_SEQUENCES = {
  effectStart: (scene, event) => seeded(scene, event) ?? bound(scene, event),
  damage: (scene, event) => sapped(scene, event) ?? squeezed(scene, event),
  heal: (scene, event) => drained(scene, event) ?? wish(scene, event),
  effectEnd: (scene, event) => seedFreed(scene, event) ?? freed(scene, event),
} as const satisfies Sequences
