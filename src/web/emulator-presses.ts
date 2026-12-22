// The emulator page's Start, Restart and the button for the other side (#8, #51, #69, #215). DOM-
// free, so a Node spec covers them; main.ts hands them the session, the page's buttons and status
// line, and the audio hand-over.
import type { AudioHandOver } from './emulator'
import { flipSides } from './flip'
import type { PickView } from './pick-lines'
import type { ReplaySummary } from './replay-choice'
import type { Session } from './session'
import * as say from './status'

/**
 * What a press reads and writes of the page: its two buttons, the replay it shows, its status line
 * and failures.
 */
export interface PressView extends Pick<PickView, 'shownReplay' | 'showReplay' | 'ratingsNote'> {
  readonly start: { disabled: boolean }
  readonly restart: { disabled: boolean }
  readonly status: (line: string | say.StatusLine) => void
  readonly failure: (error: unknown) => void
}

/** Runs a handler's work; a failure becomes its visitor line, with the module's words as detail. */
export function act(view: Pick<PressView, 'failure'>, work: () => unknown): void {
  Promise.resolve()
    .then(work)
    .catch((error: unknown) => {
      view.failure(error)
    })
}

/** The handlers of the clicks on Start, Restart and "Watch from the other side". */
export function emulatorPresses(
  session: Pick<Session, 'start' | 'restart' | 'seeFrom' | 'picking' | 'chosen' | 'playing'>,
  view: PressView,
  audio: Pick<AudioHandOver, 'open'>,
) {
  let running = ''
  /** The replay the emulator runs, and the one a start on its way is for. */
  let ran: ReplaySummary | undefined
  let aimed: ReplaySummary | undefined
  /** Starts the pick once `ready` says that it still stands. */
  const start = (ready: Promise<boolean>): void => {
    // Before any await: Firefox opens audio only while the tap's activation lasts (#51).
    audio.open()
    view.status(say.STARTING_LINE)
    view.start.disabled = true
    aimed = view.shownReplay()
    act(view, async () => {
      try {
        if (!(await ready)) return
        const starting = session.start()
        // The pick the start took, which may still be on its way (#215).
        void session.chosen().then((chosen) => {
          aimed = chosen?.summary
        })
        const started = await starting
        ran = started
        running = started.label
        view.status(say.startLine(started.label))
        view.restart.disabled = false
      } finally {
        view.start.disabled = false
      }
    })
  }
  // The page cannot tell END in mGBA, so a game past its battle still holds its replay.
  const holds = (shown: ReplaySummary): boolean =>
    view.start.disabled ? aimed === shown : session.playing() !== undefined && ran === shown
  return {
    start: (): void => {
      start(Promise.resolve(true))
    },
    // In the click itself, with no act: the adapter's Restart resumes the sound, and Firefox may
    // refuse a resume that runs after the handler first yields (#69).
    restart: (): void => {
      try {
        session.restart()
        view.status(say.restartLine(running))
      } catch (error: unknown) {
        view.failure(error)
      }
    },
    flip: (): void => {
      const startAgain = (turned: Promise<boolean>) => {
        start(turned)
        return Promise.resolve(undefined)
      }
      flipSides(session, view, { holds, startAgain }).then(
        (line) => {
          if (line !== undefined) view.status(line)
        },
        (error: unknown) => {
          view.failure(error)
        },
      )
    },
  }
}
