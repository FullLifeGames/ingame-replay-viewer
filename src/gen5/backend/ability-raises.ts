// The server's sequences of an ability that raises a stat inside its pop-up (#202): Download's
// raise as its holder comes in, Speed Boost's at a turn's end, Defiant's after a drop, and
// Justified's and Rattled's after a hit. Each handler pushes BTL_HANDLER_STAT_CHANGE with the
// pop-up flag, and BattleHandler_StatChange opens the holder's pop-up, runs
// ServerControl_StatChangeCore (the stage op, its effect and the line) and closes the pop-up. The
// log writes the ability's line and then the raise, so the ability's event writes the whole run
// with the raise's commands, whose own event writes nothing: a turn's end puts each event in an
// action of its own, and a pop-up must not stand open across two blocks. Before turn 1 the game
// runs Download itself with our spreads (rules.ts), which can raise the other stat than the log.
// Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { type EffectScene, inPopup } from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { effectId } from './names.ts'
import type { EventOf } from './rules.ts'
import { STAT_SEQUENCES } from './stats.ts'

/** The abilities that raise a stat in their pop-up, by @pkmn's ability ID: the handlers of
 * Download, Speed Boost, Defiant, Justified and Rattled. */
export const RAISERS: ReadonlySet<string> = new Set([
  'download',
  'speedboost',
  'defiant',
  'justified',
  'rattled',
])

/** Whether `event` is a line of a raising ability: `-ability` with its `boost`, no cause. */
const isRaiser = (event: ScriptEvent | undefined): event is EventOf<'ability'> =>
  event?.kind === 'ability' &&
  event.cause === undefined &&
  event.detail === 'boost' &&
  RAISERS.has(effectId('ability', event.ability) ?? '')

/** Whether `event` is the raise that `before`, the event ahead of it, announces: a raise of the
 * holder with no cause of its own. */
const isRaiseOf = (
  before: ScriptEvent | undefined,
  event: ScriptEvent | undefined,
): event is EventOf<'statChange'> =>
  isRaiser(before) &&
  event?.kind === 'statChange' &&
  event.cause === undefined &&
  event.stages > 0 &&
  sameRef(event.who, before.who)

/** Whether `event`, at `at` in `events`, is the ability's line or the raise of an ability that
 * `target` holds: what a multi-hit's loop may hold between two hits (multi-hit.ts). */
export function isRaiseOfTarget(
  events: readonly ScriptEvent[],
  at: number,
  target: PokemonRef,
): boolean {
  const [before, event] = [events[at - 1], events[at]]
  if (isRaiser(event)) return sameRef(event.who, target) && isRaiseOf(event, events[at + 1])
  return isRaiseOf(before, event) && sameRef(event.who, target)
}

/** The log lines of the raise that an ability's event at `at` writes with its pop-up: the raise's
 * own event writes nothing, so its line shows in the block of the ability's. */
export function raiseShows(events: readonly ScriptEvent[], at: number): number[] {
  const [event, raise] = [events[at], events[at + 1]]
  return isRaiseOf(event, raise) ? [raise.line] : []
}

/** The holder's pop-up around the raise that follows the ability's line. */
export function popupRaise(scene: EffectScene, event: EventOf<'ability'>) {
  const raise = scene.events[scene.at + 1]
  const holder = scene.state.inPlace(event.who)
  if (!isRaiser(event) || !isRaiseOf(event, raise) || holder === undefined) return undefined
  const commands = STAT_SEQUENCES.statChange(scene, raise)
  return commands && inPopup(holder.monId, commands)
}

/** The raise that the ability's event wrote with its pop-up: no commands of its own, and none
 * where the ability's event waits unplayed. */
export function raised(
  scene: EffectScene,
  event: EventOf<'statChange'>,
): ServerCommand[] | undefined {
  const before = scene.events[scene.at - 1]
  if (!isRaiser(before) || !isRaiseOf(before, event)) return undefined
  return popupRaise({ ...scene, at: scene.at - 1 }, before) && []
}
