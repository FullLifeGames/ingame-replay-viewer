// The server's sequences of the moves' own effects (#109, lane plan D8; #141): Protect's line and
// the line of a move it blocks, Focus Punch's focus, a drain's heal, a recoil, a status move's heal
// of its user and Pursuit's activation on a switch, each in the order pokebw2's
// src/battle/handler/move_handlers.c and src/battle/btl_server_flow.c put it into the queue.
// HandlerProtect also sets a turn flag and its counter, and HandlerFocuspunch a turn flag; the
// client's view never reads them, so the sequences leave them out. Pure: every number of the game
// comes in from build/gen5/bw2.json.
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { type EffectScene, message, recoverHp, type Sequences, simpleHp } from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { conditionCauseId, effectId, gen5 } from './names.ts'
import type { EventOf } from './rules.ts'

/** Whether another effect called the move: its `[from]` names something else than the move
 * itself (Pursuit on a switch, which HandlerPursuitStart only moves ahead of the switch) and than
 * a locked move's next turn (`lockedmove`, which the client sets as the turn's fight action).
 * ServerControl_Fight runs both as any move, with the move's own line. */
export function isCalledMove(move: EventOf<'move'>): boolean {
  const by = move.calledBy
  if (by === undefined) return false
  const itself = by.kind === undefined && effectId('move', by.name) === effectId('move', move.move)
  return !itself && conditionCauseId(by) !== 'lockedmove'
}

/** The effect that lasts the turn:
 * - Protect (HandlerProtect through BattleHandler_Message): its line;
 * - Focus Punch (HandlerFocuspunch): BattleHandler_EffectAtPos hides the message window and plays
 *   the focus effect at the user's position, then the handler's line. The window's argument is
 *   the literal ServerControl_TurnCheck puts too, and the handler names no second position. */
function singleTurn(scene: EffectScene, event: EventOf<'singleTurn'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined) return undefined
  const id = effectId('move', event.effect.name)
  if (id === 'protect') return [message(scene, LINES.protected, [who.monId])]
  if (id !== 'focuspunch') return undefined
  const { hideWindow, focusEffect } = scene.numbers.effects
  return [
    { command: 'SC_HIDE_MSG_WINDOW', args: [hideWindow] },
    { command: 'SC_EFFECT_BY_POS', args: [who.pos, focusEffect] },
    message(scene, LINES.focusing, [who.monId]),
  ]
}

/** ServerControl_RemoveNoEffectTargets: the line of a Pokémon whose protection blocks the move. */
function block(scene: EffectScene, event: EventOf<'block'>): ServerCommand[] | undefined {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || effectId('move', event.effect.name) !== 'protect') return undefined
  return [message(scene, LINES.protectBlocked, [who.monId])]
}

/** ServerControl_DamageDrain: ServerControl_RecoverHPCore's effect, HP and gauge through
 * ServerControl_DrainCore, then the line that names the Pokémon drained (`[of]`). */
function drain(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  const drained = event.source && scene.state.inPlace(event.source)
  const drains = event.cause?.kind === undefined && event.cause?.name === 'drain'
  if (who === undefined || drained === undefined || !drains) return undefined
  return [
    ...recoverHp(scene, event.who, event.hp, who),
    message(scene, LINES.drained, [drained.monId]),
  ]
}

/** ServerControl_CalcRecoil: the recoil of the action's move on its user (`[from] Recoil`), whose
 * HP and gauge ServerControl_SimpleDamageCore moves before the line it set up with the user. */
function recoil(scene: EffectScene, event: EventOf<'damage'>) {
  const who = scene.state.inPlace(event.who)
  const move = scene.action[0]
  const onUser = move?.kind === 'move' && sameRef(move.user, event.who)
  if (who === undefined || !onUser || conditionCauseId(event.cause) !== 'recoil') return undefined
  return [
    ...simpleHp(scene, event.who, event.hp, who.monId),
    message(scene, LINES.recoil, [who.monId]),
  ]
}

/** Whether @pkmn's Gen 5 data gives `move` the category Status and the target `self`: the moves
 * whose heal of their user goes through ServerControl_SimpleRecover. */
function healsItsUser(move: string): boolean {
  const entry = gen5.moves.get(move)
  return entry?.category === 'Status' && entry.target === 'self'
}

/** ServerControl_SimpleRecover: a status move's heal of its user, with no `[from]` and a line of
 * its own (Rest's heal is silent), through ServerControl_RecoverHP and
 * ServerControl_RecoverHPCore, then the line with the Pokémon healed. */
function selfRecover(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  const move = scene.action[0]
  if (who === undefined || move?.kind !== 'move' || isCalledMove(move)) return undefined
  const plain = event.cause === undefined && event.silent !== true
  if (!plain || !sameRef(move.user, event.who) || !healsItsUser(move.move)) return undefined
  return [
    ...recoverHp(scene, event.who, event.hp, who),
    message(scene, LINES.hpRestored, [who.monId]),
  ]
}

/** Pursuit on a switch: HandlerPursuitStart only queues the interrupt, and
 * ServerControl_SwitchOut runs the Pursuit's action through ActionOrder_InterruptProc before its
 * recall, so the server puts nothing for the activation. */
const pursuit = (_: EffectScene, event: EventOf<'effectActivate'>) =>
  event.effect.kind === 'move' && effectId('move', event.effect.name) === 'pursuit' ? [] : undefined

/** The moves' own effects by the kind of event they write. */
export const MOVE_EFFECT_SEQUENCES = {
  singleTurn,
  block,
  heal: (scene, event) => drain(scene, event) ?? selfRecover(scene, event),
  damage: recoil,
  effectActivate: pursuit,
} as const satisfies Sequences
