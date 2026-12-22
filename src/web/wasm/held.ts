// What the viewer's game holds (#215): the replay a run plays or a press on Start or Restart waits
// to run, and the stream Restart plays. DOM-free, so a Node spec covers it.
import { isOver, type PausedRun } from './pause'

/** A run as the hold reads it: whether it still plays, and the summary of its replay. */
export interface HeldRun extends PausedRun {
  readonly summary?: object | undefined
}

export function heldReplay<P extends { readonly summary?: object | undefined }>(
  current: () => HeldRun | undefined,
) {
  let last: P | undefined
  let aimed: object | undefined
  let waiting = 0
  const playing = (): object | undefined => {
    const run = current()
    return run === undefined || isOver(run) ? undefined : run.summary
  }
  return {
    /** The stream Restart plays: the one that ran last. */
    last: (): P | undefined => last,
    ran: (pick: P): void => {
      last = pick
    },
    /** Runs a press for the replay `summary`; the press holds it until it settles. */
    pressing: async <T>(summary: object | undefined, press: () => Promise<T>): Promise<T> => {
      waiting += 1
      aimed = summary
      try {
        return await press()
      } finally {
        waiting -= 1
      }
    },
    /** Notes the replay a waiting press turned out to be for. */
    aim: (summary: object | undefined): void => {
      aimed = summary
    },
    holds: (summary: object): boolean => (waiting > 0 ? aimed : playing()) === summary,
    /** Hands Restart the other side of its replay, `after`, when it was the shown one. */
    turned: (before: object, after: P | undefined): void => {
      if (after !== undefined && last?.summary === before) last = after
    },
  }
}
