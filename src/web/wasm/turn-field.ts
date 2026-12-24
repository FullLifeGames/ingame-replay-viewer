// The rules of the viewer's turns that read its stream and its worker (#217): the stream a press
// plays for its turn, when Previous turn and Next turn rest, and the turn of the run on screen.
// DOM-free, so a Node spec holds them; the field's own rules and elements are in ../turn-row.ts.
import { streamFromTurn } from '../../gen3/jump'
import type { ReplaySummary } from '../replay-choice'
import type { PanelRun } from '../status'
import { pastEnd, type StepsAt } from '../turn-row'
import { readOpening, readStatus } from './protocol'
import type { Picked } from './run'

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
 * Where the steps of `run` stand (../turn-row.ts), counted from the turn of a press that waits;
 * undefined for a run without a replay.
 */
export const stepsAt = (run: TurnRun | undefined, waiting?: number): StepsAt | undefined =>
  run?.summary === undefined
    ? undefined
    : { turn: waiting ?? turnNow(run), last: run.summary.lastTurn }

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
