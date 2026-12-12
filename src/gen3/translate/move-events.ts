// The events that a move logs, in one place for all who read ahead of it.
import type { BattleScript, ScriptEvent } from '../../script/events'

/**
 * The events that start the next action. A Z-Power line starts the Z-Move after it, so the lines
 * of a spread move before it stay with that move (#163).
 */
const ACTIONS: ReadonlySet<ScriptEvent['kind']> = new Set(['move', 'zPower', 'cant', 'turn'])

/** The result of the battle, which Showdown can log before the move's hit count (#163). */
const RESULTS: ReadonlySet<ScriptEvent['kind']> = new Set(['win', 'tie'])

/**
 * The events the move at `line` logs, from the index `first` on: up to the next action, or the
 * empty line that Showdown puts before the end of the turn (`case 'residual': this.add('')`,
 * sim/battle.ts). A hit count right after the result belongs to the move: its user fainted on the
 * last hit and ended the battle before the count.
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
  if (length === -1) return events.slice(first)
  const own = events.slice(first, first + length)
  const [result, count] = events.slice(first + length)
  const late = result !== undefined && RESULTS.has(result.kind) && count?.kind === 'hitCount'
  return late ? [...own, count] : own
}

/** The move event in hand: the last one before the index `at`, whose lines the event at `at` is among. */
export const moveInHand = ({ events }: BattleScript, at: number) =>
  events.slice(0, at).findLast((event) => event.kind === 'move')
