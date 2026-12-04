// The events that a move logs, in one place for all who read ahead of it.
import type { BattleScript, ScriptEvent } from '../../script/events'

/** The events that start the next action. */
const ACTIONS: ReadonlySet<ScriptEvent['kind']> = new Set(['move', 'cant', 'turn'])

/**
 * The events the move at `line` logs, from the index `first` on: up to the next action, or the
 * empty line that Showdown puts before the end of the turn (`case 'residual': this.add('')`,
 * sim/battle.ts).
 */
export function eventsOfMove(
  { events, dropped }: BattleScript,
  { line }: { readonly line: number },
  first: number,
): readonly ScriptEvent[] {
  const spacer = dropped.find((drop) => drop.line > line && drop.reason === 'spacer')
  const end = spacer?.line ?? Infinity
  const length = events
    .slice(first)
    .findIndex((event) => event.line > end || ACTIONS.has(event.kind))
  return events.slice(first, length === -1 ? undefined : first + length)
}
