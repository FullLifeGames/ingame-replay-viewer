// The opening of a jump to a turn (#217): the stream starts with a catch-up (src/gen3/jump/),
// which the game plays out of sight and out of earshot, as fast as it can. The page writes the
// number of the instruction that starts the turn into the control words before the worker starts
// (protocol.ts). While it stands there, the worker hands on no frame and no sound and waits for
// nothing, and the page grants nothing and keeps the last picture. The worker clears the word with
// the first frame it shows, and the page's clock starts there. DOM-free.
import type { TickClock } from './clock.ts'
import type { Progress } from './progress.ts'
import { readOpening } from './protocol.ts'

/**
 * The most frames that stay out of sight, two minutes of the game: a catch-up that stalls then
 * shows, and the game is never silent for good. The longest of the test replays takes under 2,000.
 */
export const OPENING_FRAMES = 7200

/**
 * The worker's side: whether the frame the game just drew stays out of sight. It shows the frame
 * once the game reached the turn, on a refusal or the stream's end, and after OPENING_FRAMES.
 */
export function openingGate(control: Int32Array): (progress: Progress) => boolean {
  let hidden = 0
  return ({ done, error, finished }) => {
    const opening = readOpening(control)
    if (opening === 0 || done >= opening || error !== 0 || finished) return false
    hidden++
    return hidden <= OPENING_FRAMES
  }
}

/** A run as the opening sees it. */
export interface OpeningRun {
  readonly control: Int32Array
  readonly clock: Pick<TickClock, 'resume'>
  /** The opening of its pick; 0 for a replay from its start. */
  readonly opening: number
  /** When the press that started it came. */
  readonly pressedAt: number
  /** The milliseconds from the press to the first frame shown, once the page saw it. */
  openedMs: number | undefined
}

/**
 * The page's side, asked on each animation frame: whether the run still goes to its turn. On the
 * first ask after it got there, the clock counts from `now`, so the game does not race through
 * the frames it would have been owed for the wait. A pause stays.
 */
export function stillOpening(run: OpeningRun, now: number): boolean {
  if (run.opening === 0 || run.openedMs !== undefined) return false
  if (readOpening(run.control) > 0) return true
  run.openedMs = now - run.pressedAt
  run.clock.resume(now)
  return false
}
