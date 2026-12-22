// The server's sequences of a switch, a drag and a send-in (#108, lane plan D2, D3, D4, D6, D7;
// #142), each in the order pokebw2's src/battle/btl_server_flow.c puts it into the queue. The
// sequence calls the battle state's `sendIn` itself, so the party swaps once (battle-state.ts).
// The game picks the recall and send-out lines itself (BattleClient_GetRecallMsg,
// BattleClient_ScSendOut in btl_client.c), so no message ID goes out for either. The switch-in
// effects that ServerControl_AfterSwitchIn runs come as their own events since #109
// (abilities.ts, effects.ts, rules.ts). Pure: every number of the game comes in from
// build/gen5/bw2.json.
import type { ServerCommand } from '../server-cmd.ts'
import type { SendIn } from './battle-state.ts'
import { ejectedCommands } from './eject-button.ts'
import { plainFallback } from './fallbacks.ts'
import { sameRef } from './hits.ts'
import { isRedCard } from './items.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { gen5 } from './names.ts'
import { recallLine, recalledUnderPursuit } from './pursuit.ts'
import { selfSwitchCommands } from './self-switch.ts'
import {
  moveNumber,
  NO_LINE,
  type Out,
  sendInCommands,
  SHOW_LINE,
  type SwitchIn,
  type SwitchScene,
  switchOutCore,
} from './switch-out.ts'

/** The move whose drag effect HandlerRedCard passes too. The generator holds the two effects to each
 * other (scripts/gen5-bw2-switch.ts, #159). */
export const RED_CARD_DRAG = 'MOVE_DRAGON_TAIL'

/** Whether a Red Card drags the attacker out: the log ends the card between its last move and the
 * drag, and names the Pokémon that leaves as the card's attacker (`[of]`). */
function byRedCard({ events, at, lastMove }: SwitchScene, event: SwitchIn): boolean {
  if (lastMove === undefined || event.replaces === undefined) return false
  const { replaces } = event
  return events
    .slice(events.indexOf(lastMove), at)
    .some((one) => isRedCard(one) && sameRef(replaces, one.source))
}

/** The effect SC_RECALL shows as the log's last move `move` drags, or undefined for a drag that
 * plays with Roar's look and is listed. A move that @pkmn's Gen 5 data marks as forcing a switch
 * reaches ServerControl_ForceSwitchCore with an effect of its own: a status move (Roar,
 * Whirlwind) through ServerControl_ForceSwitch's, a damaging one (Dragon Tail, Circle Throw)
 * through HandlerCircleThrow's. Red Card's drag follows a move that forces none, and
 * HandlerRedCard passes RED_CARD_DRAG's. */
function dragEffect(scene: SwitchScene, event: SwitchIn): number | undefined {
  const { flow } = scene.numbers
  if (byRedCard(scene, event)) return flow.dragEffects[RED_CARD_DRAG]
  const data = scene.lastMove && gen5.moves.get(scene.lastMove.move)
  if (data?.forceSwitch !== true) return undefined
  if (data.category === 'Status') return flow.switchEffects.drag
  return moveNumber(flow.dragEffects, data, 'the drag effect')
}

/** ServerControl_ForceSwitchCore: the recall with the drag's effect, the send-in without its
 * line, then the drag's line naming the Pokémon dragged out (D4). ServerControl_CheckFainted's
 * faint line comes before the fall, and ServerControl_ExecuteMove puts Roar's SC_MOVE_ANIM in its
 * reserved place before the effects, so Roar's look ends before the recall: the server's order
 * (plan D2). */
function drag(scene: SwitchScene, event: SwitchIn, sent: SendIn, out: Out): ServerCommand[] {
  const effect = dragEffect(scene, event)
  if (effect === undefined) scene.fallbacks.push(plainFallback(event, scene.lastMove?.move))
  const commands = [
    ...switchOutCore(scene, out, effect ?? scene.numbers.flow.switchEffects.drag),
    ...sendInCommands(scene, event, sent, NO_LINE),
  ]
  const { monId } = scene.state.placed(event.who, event.line)
  const line = lineId(scene.numbers.text, GEN5_LINES.draggedOut)
  return [...commands, { command: 'SC_MSG_SET', message: line, args: [monId] }]
}

/** Whether Pursuit's activation put the recall line of the Pokémon that leaves (pursuit.ts). The
 * game's mon ID tells it, as the log names another Pokémon where the Pursuit ends a disguise. It is
 * read before the party swaps. */
function recalledBefore({ events, at, state }: SwitchScene, { replaces }: SwitchIn): boolean {
  if (replaces === undefined) return false
  const leaves = state.monIdOf(replaces)
  return recalledUnderPursuit(events, at).some((who) => state.monIdOf(who) === leaves)
}

/**
 * The commands of a switch-in after the leads:
 * - after a faint (BtlServerFlow_RunFaintSwitch): the send-in alone, with its line;
 * - a drag: `drag`;
 * - after U-turn or Volt Switch, or by Baton Pass: the move's own sequence (self-switch.ts);
 * - after an Eject Button's use: its own (eject-button.ts);
 * - any other switch by choice (ServerControl_ChangePokemon): ServerDisplay_RecallMessage's
 *   SC_RECALL_MSG, which a Pursuit's activation put already (pursuit.ts),
 *   ServerControl_SwitchOutCore with ServerControl_SwitchOut's effect, then the send-in with its
 *   line.
 * Throws by name where the game's party cannot follow the log (party-state.ts).
 */
export function switchCommands(scene: SwitchScene, event: SwitchIn): ServerCommand[] {
  const recalled = recalledBefore(scene, event)
  const sent = scene.state.sendIn(event)
  const { out } = sent
  if (out === undefined) return sendInCommands(scene, event, sent, SHOW_LINE)
  if (event.dragged) return drag(scene, event, sent, out)
  const leaving = { ...sent, out }
  return (
    selfSwitchCommands(scene, event, leaving) ??
    ejectedCommands(scene, event, leaving) ?? [
      ...(recalled ? [] : [recallLine(sent.client, out.monId)]),
      ...switchOutCore(scene, out, scene.numbers.flow.switchEffects.switchOut),
      ...sendInCommands(scene, event, sent, SHOW_LINE),
    ]
  )
}
