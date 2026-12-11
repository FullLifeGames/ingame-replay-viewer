// The server's sequences of a switch that its user's move makes (#142, plan D1, D4, D5), by the
// switch-in's cause and @pkmn's Gen 5 data of that move, in the order pokebw2's
// src/battle/handler/move_handlers.c and src/battle/btl_server_flow.c put them into the queue.
// A switch by choice after a move of the other side never carries the cause. Pure: every number
// of the game comes in from build/gen5/bw2.json.
import type { Move } from '@pkmn/data'

import type { ScriptEvent } from '../../script/events.ts'
import type { Effect, PokemonRef } from '../../script/types.ts'
import type { TextNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { gen5 } from './names.ts'
import { wentBackUnderPursuit } from './pursuit.ts'
import { refKey } from './slots.ts'
import { isSubstitute } from './substitute.ts'
import {
  type Leaving,
  moveNumber,
  sendInCommands,
  SHOW_LINE,
  type SwitchIn,
  type SwitchScene,
  switchOutCore,
} from './switch-out.ts'

/** The move of a switch-in's cause, by @pkmn's Gen 5 data. */
const causeMove = (cause: Effect | undefined): Move | undefined =>
  cause === undefined ? undefined : gen5.moves.get(cause.name)

/** Whether a switch-in comes by Baton Pass: the move that @pkmn's Gen 5 data marks as passing its
 * user's stat stages and effects (`selfSwitch: 'copyvolatile'`). */
const byBatonPass = (event: SwitchIn): boolean =>
  causeMove(event.cause)?.selfSwitch === 'copyvolatile'

const isSubstituteEvent = (event: ScriptEvent, key: string) =>
  (event.kind === 'effectStart' || event.kind === 'effectEnd') &&
  refKey(event.who) === key &&
  isSubstitute(event.effect)

/** Whether `ref` holds a Substitute before the event at `at`: its last start or end since it came
 * in, or the doll a Baton Pass brought it. */
function holdsSubstitute(events: readonly ScriptEvent[], at: number, ref: PokemonRef): boolean {
  const key = refKey(ref)
  const before = events.slice(0, at)
  const last = before.findLastIndex(
    (event) =>
      isSubstituteEvent(event, key) || (event.kind === 'switchIn' && refKey(event.who) === key),
  )
  const event = before[last]
  if (event?.kind !== 'switchIn') return event?.kind === 'effectStart'
  return (
    byBatonPass(event) &&
    event.replaces !== undefined &&
    holdsSubstitute(events, last, event.replaces)
  )
}

/** HandlerUturn's went-back line of the Pokémon `monId` of the side's client `client`. One line
 * for both places that write it: the switch, and Pursuit's activation that comes first. */
export const wentBackLine = (text: TextNumbers, monId: number, client: number): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(text, GEN5_LINES.wentBack),
  args: [monId, client],
})

/** Whether Pursuit's activation put the went-back line of the Pokémon `monId` already. */
const saidUnderPursuit = ({ events, at, state }: SwitchScene, monId: number): boolean =>
  wentBackUnderPursuit(events, at).some((who) => state.monIdOf(who) === monId)

/** HandlerUturn for U-turn and Volt Switch: BattleHandler_Switch with the went-back line (its
 * user's mon ID and client) and ServerControl_SwitchOut, then BattleHandler_EffectAtPos with the
 * move's own effect at the user's place and no window hide; ServerControl_MidTurnSwitchIn's
 * send-in with its line follows. */
function wentBack(scene: SwitchScene, event: SwitchIn, sent: Leaving, move: Move) {
  const { out } = sent
  const { text, flow } = scene.numbers
  const effect = moveNumber(flow.selfSwitchEffects, move, 'the switch effect')
  return [
    ...(saidUnderPursuit(scene, out.monId) ? [] : [wentBackLine(text, out.monId, sent.client)]),
    ...switchOutCore(scene, out, flow.switchEffects.switchOut),
    { command: 'SC_EFFECT_BY_POS', args: [out.pos, effect] },
    ...sendInCommands(scene, event, sent, SHOW_LINE),
  ]
}

/** HandlerBatonPass: BattleHandler_SetContinueFlag's SC_OP_SET_CONDITION_FLAG with the Baton Pass
 * flag, then BattleHandler_Switch with no line and no Pursuit (ServerControl_SwitchOut's flag);
 * the send-in with its line follows. As the new Pokémon comes in, HandlerPosBatonPass runs
 * BattleHandler_BatonPass: SC_OP_BATON_PASS, and SC_SUBSTITUTE_CREATE at its position when a
 * Substitute passes. That handler is a position's: BattleEvent_AddItem sorts the items by their
 * factor's priority, and a position's runs before a side's, so the op ends the switch-in's own
 * commands, before a hazard's hit (plan D5). */
function batonPass(scene: SwitchScene, event: SwitchIn, sent: Leaving) {
  const { out } = sent
  const { flow } = scene.numbers
  const { monId, pos } = scene.state.placed(event.who, event.line)
  const doll = holdsSubstitute(scene.events, scene.at, out.ref)
  return [
    { command: 'SC_OP_SET_CONDITION_FLAG', args: [out.monId, flow.batonPassFlag] },
    ...switchOutCore(scene, out, flow.switchEffects.switchOut),
    ...sendInCommands(scene, event, sent, SHOW_LINE),
    { command: 'SC_OP_BATON_PASS', args: [out.monId, monId] },
    ...(doll ? [{ command: 'SC_SUBSTITUTE_CREATE', args: [pos] }] : []),
  ]
}

/** The commands of a switch-in that its user's move makes, or undefined for any other switch by
 * choice. */
export function selfSwitchCommands(
  scene: SwitchScene,
  event: SwitchIn,
  sent: Leaving,
): ServerCommand[] | undefined {
  const move = causeMove(event.cause)
  if (move?.selfSwitch === true) return wentBack(scene, event, sent, move)
  return byBatonPass(event) ? batonPass(scene, event, sent) : undefined
}
