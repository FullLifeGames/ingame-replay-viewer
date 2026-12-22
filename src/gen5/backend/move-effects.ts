// The server's sequences of the moves' own effects (#109, lane plan D8; #141): Protect's line and
// the line of a move it blocks, Wide Guard's and Quick Guard's (#225), Focus Punch's focus, a
// drain's heal, a recoil, a status move's heal of its user and Pursuit's activation on a switch,
// each in the order pokebw2's src/battle/handler/move_handlers.c and src/battle/btl_server_flow.c
// put it into the queue.
// HandlerProtect also sets a turn flag and its counter, and HandlerFocuspunch a turn flag; the
// client's view never reads them, so the sequences leave them out. Pure: every number of the game
// comes in from build/gen5/bw2.json.
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_DOUBLES_LINES } from './doubles-lines.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { type EffectScene, message, recoverHp, type Sequences, simpleHp } from './effect-scene.ts'
import { sideOf } from './field.ts'
import { sameRef } from './hits.ts'
import type { Gen5Line } from './lines.ts'
import { conditionCauseId, effectId, gen5, isHeldCall } from './names.ts'
import { isPursuit, recalledUnderPursuit, recallLine, wentBackUnderPursuit } from './pursuit.ts'
import type { EventOf } from './rules.ts'
import { wentBackLine } from './self-switch.ts'

/** Follow Me and Rage Powder, by @pkmn's ID: HandlerFollowMeTextSet serves both, with one line. */
export const ATTENTION_MOVES: ReadonlySet<string> = new Set(['followme', 'ragepowder'])

/** The line of a move that guards its user for the turn, by @pkmn's ID. */
const STALLING_LINES: Readonly<Partial<Record<string, Gen5Line>>> = {
  protect: LINES.protected,
  endure: LINES.braced,
}

/** The guards of a side by @pkmn's ID, each with its own line as CommonCreateSideEffect puts it and
 * the line of a Pokémon it takes out of a move (HandlerSideWideGuard, HandlerSideQuickGuard). */
export const SIDE_GUARDS: Readonly<
  Partial<Record<string, { readonly set: Gen5Line; readonly blocked: Gen5Line }>>
> = {
  wideguard: { set: LINES.wideGuardSet, blocked: GEN5_DOUBLES_LINES.wideGuardBlocked },
  quickguard: {
    set: GEN5_DOUBLES_LINES.quickGuardSet,
    blocked: GEN5_DOUBLES_LINES.quickGuardBlocked,
  },
}

/** The effect that lasts the turn:
 * - Protect and Endure (HandlerProtect and HandlerEndure through BattleHandler_Message): a line
 *   each;
 * - Helping Hand (HandlerHelpingHandReady through BattleHandler_Message, #167): the line that
 *   names its user (`[of]`) and the ally it readies;
 * - Focus Punch (HandlerFocuspunch): BattleHandler_EffectAtPos hides the message window and plays
 *   the focus effect at the user's position, then the handler's line. The window's argument is
 *   the literal ServerControl_TurnCheck puts too, and the handler names no second position;
 * - Wide Guard and Quick Guard (HandlerWideGuard, HandlerQuickGuard, #202): CommonCreateSideEffect's
 *   standard line with the user's side;
 * - Follow Me and Rage Powder (HandlerFollowMeTextSet through BattleHandler_Message): the line
 *   with the user. The bait that redirects a move puts nothing. */
function singleTurn(scene: EffectScene, event: EventOf<'singleTurn'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined) return undefined
  const id = effectId('move', event.effect.name) ?? ''
  const line = STALLING_LINES[id]
  if (line !== undefined) return [message(scene, line, [who.monId])]
  const guard = SIDE_GUARDS[id]
  if (guard !== undefined) return [message(scene, guard.set, [sideOf(scene, event.who.side)])]
  if (ATTENTION_MOVES.has(id)) return [message(scene, LINES.followMe, [who.monId])]
  if (id === 'helpinghand') {
    const user = event.source && scene.state.inPlace(event.source)
    return user && [message(scene, GEN5_DOUBLES_LINES.readyHelp, [user.monId, who.monId])]
  }
  if (id !== 'focuspunch') return undefined
  const { hideWindow, focusEffect } = scene.numbers.effects
  return [
    { command: 'SC_HIDE_MSG_WINDOW', args: [hideWindow] },
    { command: 'SC_EFFECT_BY_POS', args: [who.pos, focusEffect] },
    message(scene, LINES.focusing, [who.monId]),
  ]
}

/** ServerControl_RemoveNoEffectTargets: the line of a Pokémon whose protection, its own or its
 * side's, blocks the move. The log writes Quick Guard's with no `move:`. */
function block(scene: EffectScene, event: EventOf<'block'>): ServerCommand[] | undefined {
  const who = scene.state.inPlace(event.who)
  const id = effectId('move', event.effect.name) ?? ''
  const line = id === 'protect' ? LINES.protectBlocked : SIDE_GUARDS[id]?.blocked
  return who && line && [message(scene, line, [who.monId])]
}

/** ServerControl_DamageDrain: ServerControl_RecoverHPCore's effect, HP and gauge through
 * ServerControl_DrainCore, then the line that names the Pokémon drained (`[of]`). */
function drain(scene: EffectScene, event: EventOf<'heal'>) {
  const who = scene.state.inPlace(event.who)
  const drained = event.source && scene.state.inPlace(event.source)
  const drains = conditionCauseId(event.cause) === 'drain'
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
  if (who === undefined || move?.kind !== 'move' || isHeldCall(move)) return undefined
  const plain = event.cause === undefined && event.silent !== true
  if (!plain || !sameRef(move.user, event.who) || !healsItsUser(move.move)) return undefined
  return [
    ...recoverHp(scene, event.who, event.hp, who),
    message(scene, LINES.hpRestored, [who.monId]),
  ]
}

/** Pursuit on a switch (pursuit.ts): the line of the Pokémon that leaves, which
 * ServerControl_ChangePokemon puts before ServerControl_SwitchOut runs the Pursuit: the recall line
 * of a switch by choice, the went-back line of its own self-switch move. */
function pursuit(scene: EffectScene, event: EventOf<'effectActivate'>) {
  if (!isPursuit(event)) return undefined
  const { events, at, state, numbers } = scene
  const named = (who: PokemonRef) => sameRef(who, event.who)
  const recalled = recalledUnderPursuit(events, at + 1).find(named)
  const back = wentBackUnderPursuit(events, at + 1).find(named)
  const leaves = recalled ?? back
  if (leaves === undefined) return []
  const client = state.clientOf(leaves.side)
  const { monId } = state.placed(leaves, event.line)
  return [recalled ? recallLine(client, monId) : wentBackLine(numbers.text, monId, client)]
}

/** The moves' own effects by the kind of event they write. */
export const MOVE_EFFECT_SEQUENCES = {
  singleTurn,
  block,
  heal: (scene, event) => drain(scene, event) ?? selfRecover(scene, event),
  damage: recoil,
  effectActivate: pursuit,
} as const satisfies Sequences
