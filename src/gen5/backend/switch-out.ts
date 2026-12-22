// The parts every switch shares (#108, #142): ServerControl_SwitchOutCore's recall, Natural
// Cure's cure and the clearing, ServerControl_SwitchInFillSlot's send-in, and what a sequence
// takes. switches.ts plays a switch, a drag and a send-in with them, self-switch.ts a switch that
// a move makes. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { Move } from '@pkmn/data'

import type { ScriptEvent } from '../../script/events.ts'
import type { EffectNumbers, FlowNumbers } from '../bw2-flow-numbers.ts'
import type { BattleNumbers, PkmNumbers, TextNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState, SendIn } from './battle-state.ts'
import type { Gen5Fallback } from './fallbacks.ts'
import { freeHeld } from './hidden.ts'
import { causeId, constantMatches } from './names.ts'
import type { EventOf } from './rules.ts'
import { refKey } from './slots.ts'
import { cureOp, cureOps, setConditionOp } from './status.ts'
import { switchOutClear } from './traps.ts'

/** C's TRUE as ServerControl_SwitchInFillSlot's flag: SC_SEND_OUT shows the send-out line. */
export const SHOW_LINE = 1
/** C's FALSE as that flag: SC_SEND_OUT of a drag leaves the line out. */
export const NO_LINE = 0

/** What the sequences take: the battle state, the lines, the flow's numbers and the battle's
 * constants, the number of the turn the log began last, the log's last move before the
 * switch-in, the fallbacks, and the script's events with the switch-in's index among them. */
export interface SwitchScene {
  readonly state: BattleState
  readonly numbers: {
    readonly text: TextNumbers
    readonly flow: FlowNumbers
    readonly effects: Pick<EffectNumbers, 'conditionValues' | 'trappingMoves'>
    readonly battle: Pick<BattleNumbers, 'constants'>
    readonly pkm: Pick<PkmNumbers, 'items'>
  }
  readonly turn: number
  readonly lastMove: EventOf<'move'> | undefined
  readonly fallbacks: Gen5Fallback[]
  readonly events: readonly ScriptEvent[]
  readonly at: number
}

export type SwitchIn = EventOf<'switchIn'>
export type Out = NonNullable<SendIn['out']>
/** A send-in that sends a Pokémon back. */
export type Leaving = SendIn & { readonly out: Out }

/** Natural Cure's cure of the Pokémon that leaves by the switch-in at `at`: Showdown logs it in
 * silence right before the switch line, and HandlerNaturalCure runs at BTL_EVENT_SWITCH_OUT,
 * which ServerControl_SwitchOutConfirm fires inside ServerControl_SwitchOutCore. */
function switchOutCure(events: readonly ScriptEvent[], at: number) {
  const [cure, next] = [events[at - 1], events[at]]
  if (cure?.kind !== 'cureStatus' || next?.kind !== 'switchIn' || cure.silent !== true) {
    return undefined
  }
  const leaves = next.replaces !== undefined && refKey(next.replaces) === refKey(cure.who)
  return leaves && causeId('ability', cure.cause) === 'naturalcure' ? cure : undefined
}

/** Whether the event at `at` is a cure that the switch-out after it plays: it writes nothing of
 * its own. */
export const curedAsItLeaves = (events: readonly ScriptEvent[], at: number): boolean =>
  events[at] !== undefined && switchOutCure(events, at + 1) === events[at]

/** The log lines the switch-in at `at` shows besides its own: its Natural Cure's cure. */
export function switchOutShows(events: readonly ScriptEvent[], at: number): number[] {
  const cure = switchOutCure(events, at)
  return cure === undefined ? [] : [cure.line]
}

/** ServerControl_SwitchOutCore: SC_RECALL at the Pokémon's position with the caller's effect,
 * Natural Cure's two ops when the log cures it as it leaves, ServerControl_ClearMonDependentEffects'
 * release of the target its Sky Drop held (hidden.ts, #225) and two ops where it holds a trap of
 * ours (traps.ts, #195), then SC_OP_CLEAR_FOR_SWITCH. */
export function switchOutCore(scene: SwitchScene, out: Out, effect: number): ServerCommand[] {
  const cured = switchOutCure(scene.events, scene.at) !== undefined
  return [
    { command: 'SC_RECALL', args: [out.pos, effect] },
    ...(cured ? cureOps(scene, out.monId) : []),
    ...freeHeld(scene, out.monId),
    ...switchOutClear(scene, out),
    { command: 'SC_OP_CLEAR_FOR_SWITCH', args: [out.monId] },
  ]
}

/** The number of `record`, keyed by pokebw2's move constants, for `move`; throws by name where
 * bw2.json lacks it. */
export function moveNumber(record: Record<string, number>, move: Move, what: string): number {
  const found = Object.entries(record).find(([constant]) => constantMatches(constant, move.name))
  if (found === undefined) throw new Error(`bw2.json has no ${what} of ${move.name}`)
  return found[1]
}

/** The op that gives `who` the status the log sends it in with, where the game's Pokémon holds
 * another (#159): its disguised double got that one, `who` got its own under a disguise, or Gen 1
 * and 2 turned bad poison into poison on the switch (#162). Both ops write data alone, and the box
 * draws the icon at the send-out. */
function statusOps(scene: SwitchScene, { who, status }: SwitchIn): ServerCommand[] {
  if (!scene.state.statusTo(who, status)) return []
  const monId = scene.state.monIdOf(who)
  return [status === undefined ? cureOp(monId) : setConditionOp(scene, monId, status)]
}

/** ServerControl_SwitchInFillSlot: ServerControl_SwitchInCore's SC_OP_SETUP_ILLUSION and
 * SC_OP_SEND_IN with the log's turn (D7), then SC_SEND_OUT with the line shown or not, both at
 * the position index in the client that the Pokémon comes into (#167). Before
 * them the game's HP and status of the incoming Pokémon follow the log's when they differ (D6); the
 * box draws at the send-out, so no gauge follows the op. */
export function sendInCommands(
  scene: SwitchScene,
  event: SwitchIn,
  sent: SendIn,
  show: number,
): ServerCommand[] {
  const op = scene.state.hpTo(event.who, event.hp)
  const { client, slot, index } = sent
  return [
    ...(op === undefined ? [] : [op]),
    ...statusOps(scene, event),
    { command: 'SC_OP_SETUP_ILLUSION', args: [client] },
    { command: 'SC_OP_SEND_IN', args: [client, index, slot, scene.turn] },
    { command: 'SC_SEND_OUT', args: [client, index, slot, show] },
  ]
}
