// The rules of the viewer's turn field and its steps (#217): what a pick puts into the field, the
// stream a press plays for its turn, when Previous turn and Next turn rest, and the turn of the run
// on screen. DOM-free, so a Node spec holds them; turn-view.ts has the elements.
import { streamFromTurn } from '../../gen3/jump'
import type { ReplaySummary } from '../replay-choice'
import type { PanelRun } from '../status'
import { pastEndLine, pickedPastEndLine, pickedTurnLine } from '../turn-lines'
import { readOpening, readStatus } from './protocol'
import type { Picked } from './run'

/** A link's turn that the replay has; undefined without one and past the end. */
export const linkTurn = ({ turn, lastTurn }: ReplaySummary): number | undefined =>
  turn !== undefined && turn <= lastTurn ? turn : undefined

/** What a settled pick puts into the field, and its line when its link named a turn. */
export function onPick(summary: ReplaySummary): { field: string; line: string | undefined } {
  const { label, turn, lastTurn } = summary
  if (turn === undefined) return { field: '', line: undefined }
  return linkTurn(summary) === undefined
    ? { field: '', line: pickedPastEndLine(label, turn, lastTurn) }
    : { field: String(turn), line: pickedTurnLine(label, turn) }
}

/**
 * The field once a run began at `turn`, pressed while the field `held` this text; a number typed
 * since stays. A press on an empty field takes a link's turn, which the pick then put into it.
 */
export function afterTake(field: string, held: string, turn: number): string {
  const taken = held === '' && turn > 0 ? String(turn) : held
  return field === taken ? '' : field
}

/** The line for a turn that the replay of `summary` lacks; undefined for one it has. */
export const pastEnd = (summary: ReplaySummary | undefined, turn: number): string | undefined =>
  summary !== undefined && turn > summary.lastTurn
    ? pastEndLine(summary.label, turn, summary.lastTurn)
    : undefined

/**
 * `pick` as a run that starts at `turn` plays it, 0 for the beginning; for a turn past the end,
 * the line that says so.
 */
export function pickAt<P extends Picked & { readonly summary?: ReplaySummary }>(
  pick: P,
  turn: number,
): P | string {
  if (turn === 0) return pick
  const line = pastEnd(pick.summary, turn)
  if (line !== undefined) return line
  const { bytes, opening } = streamFromTurn(pick.stream, turn)
  return { ...pick, stream: bytes, opening }
}

/** A run as the turns read it. */
export interface TurnRun {
  readonly control: Int32Array
  readonly summary?: ReplaySummary | undefined
  /** The turn the run started at, 0 for the beginning. */
  readonly turn: number
  /** The instructions of its catch-up (opening.ts). */
  readonly opening: number
  readonly failure?: string | undefined
}

/** The turn the run is in, or still goes to; 0 before turn 1. */
export const turnNow = (run: TurnRun): number => Math.max(run.turn, readStatus(run.control).turn)

/**
 * Whether Previous turn and Next turn rest: they belong to the run on screen, so they rest without
 * one, while the page shows another replay than the run's, and while a pick is on its way.
 */
export const stepsRest = (
  run: Pick<TurnRun, 'summary'> | undefined,
  shown: ReplaySummary | undefined,
  picking: boolean,
): boolean => picking || run?.summary === undefined || run.summary !== shown

/**
 * The run as the panel reads it. It goes to its turn until the game played the catch-up; a run
 * that stopped or stalled before that names no turn it did not reach.
 */
export function panelRun(run: TurnRun): PanelRun {
  const { summary, opening } = run
  const { turn, done, error, finished } = readStatus(run.control)
  const stopped = run.failure !== undefined || error !== 0
  if (done >= opening && !stopped) return { summary, turn: turnNow(run) }
  // The worker clears the word with its first frame, at the frame limit too (opening.ts).
  const goes = readOpening(run.control) > 0 && !stopped && !finished
  return { summary, turn, going: goes ? run.turn : undefined }
}
