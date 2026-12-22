// The viewer's presses that start a run (#35): Start, Restart and "Watch from the other side"
// (#215). Each waits for the module, the stream and the sound, and the newest press alone starts a
// run in place of the current one. main.ts wires the buttons to them and draws the run.
import type { dumpPicks } from '../dump-pick'
import { flipSides } from '../flip'
import {
  PICK_DUMP,
  PICK_REPLAY,
  type ReplayChoice,
  type ReplayPlace,
  type ReplaySummary,
  SessionError,
} from '../replay-choice'
import { runningLine, type StatusLine } from '../status'
import type { AudioOpener, Sound } from './audio-opener'
import { heldReplay } from './held'
import { soundForNewRun, soundForPress } from './pause'
import { type Built, type Picked, type Run, startRun, watchRun } from './run'
import type { Runs } from './runs'
import type { WasmView } from './view'

/**
 * A pick with the summary the list shows for it and the place it came from, which a failed run
 * reports (S5-11); the hook's own stream has neither.
 */
export type ListedPick = Picked & { readonly summary?: ReplaySummary; readonly place?: ReplayPlace }

/**
 * A run with the replay label of the replay it plays, for the status lines, its summary, and its
 * stream's length for the progress line. The hook's own stream has no summary: its id labels it.
 */
export type NamedRun = Run & {
  readonly label: string
  readonly summary: ReplaySummary | undefined
  readonly streamBytes: number
}

/** The newest pick's stream with its replay's id: what the list under the game describes. */
async function pickedStream(choice: ReplayChoice): Promise<ListedPick | undefined> {
  const chosen = await choice.chosen()
  return chosen === undefined
    ? undefined
    : { id: chosen.summary.id, stream: chosen.bytes, summary: chosen.summary, place: chosen.place }
}

/** What a run's beginning touches of the page: its view, its runs and its sound. */
interface Viewing {
  readonly view: WasmView
  readonly runs: Runs<NamedRun>
  readonly audio: AudioOpener
}

/** Begins the run of `chosen` in place of the current one, which it stops. */
function beginRun(
  { view, runs, audio }: Viewing,
  module: Built,
  chosen: ListedPick,
  sound: Sound,
): NamedRun {
  const { id, summary, place } = chosen
  const run = Object.assign(startRun(module, chosen, view.speed(), sound), {
    label: summary?.label ?? id,
    summary,
    streamBytes: chosen.stream.length,
  })
  watchRun(run, (failure) => {
    if (runs.current !== run) return
    view.failure(failure, place)
    // A pick during the run showed its own counts under the run's; the stop gives them up (#200).
    view.showRun(run)
  })
  runs.replace(run)
  view.showRun(run)
  // A refused resume here shows no line: the Start's own line follows at once (S5-16).
  void soundForNewRun(run, audio)
  return run
}

/** What the presses take of the page: its picks and its dumps, beside what a run touches. */
interface Pressing extends Viewing {
  readonly choice: ReplayChoice
  readonly dumps: ReturnType<typeof dumpPicks<Built>>
}

/** The presses of the viewer that start a run. */
export function createPlays({ view, runs, audio, choice, dumps }: Pressing) {
  const held = heldReplay<ListedPick>(() => runs.current)

  /** Runs `stream` or the newest pick; a `stream` that settles to nothing starts no run. */
  const launch = async (
    stream: ListedPick | Promise<ListedPick | undefined> | undefined,
    built: Promise<Built | undefined> | undefined,
  ): Promise<StatusLine | undefined> => {
    const pressedAt = performance.now()
    const ticket = runs.nextPlay()
    const picked = Promise.resolve(stream ?? pickedStream(choice)).then((pick) => {
      held.aim(pick?.summary)
      return pick
    })
    // Before the context resumes, a paused run's sound leaves the speakers (R39).
    const press = soundForPress(runs, ticket, audio)
    try {
      const [module, chosen, sound] = await Promise.all([built, picked, press.sound])
      if (module === undefined) throw new SessionError(PICK_DUMP)
      if (chosen === undefined && stream === undefined) throw new SessionError(PICK_REPLAY)
      // A later Start or Restart came while this one waited; that one runs.
      if (chosen === undefined || !runs.isNewest(ticket)) return undefined
      held.ran(chosen)
      const run = beginRun({ view, runs, audio }, module, chosen, sound)
      run.pressedAt = pressedAt
      return runningLine(run, run)
    } finally {
      void press.settle()
    }
  }
  const play = (
    stream?: ListedPick | Promise<ListedPick | undefined>,
    built = dumps.get(),
  ): Promise<StatusLine | undefined> =>
    held.pressing(view.shownReplay(), () => launch(stream, built))

  /**
   * Watches the shown replay from the other side (#215). A run that plays it starts over, a paused
   * one too, at the speed the page shows; otherwise Restart takes the new side along.
   */
  const flip = () =>
    flipSides(choice, view, {
      holds: held.holds,
      startAgain: (turned) =>
        play(
          turned.then((same) => (same ? pickedStream(choice) : undefined)),
          dumps.forRestart(held.last() !== undefined),
        ),
      keep: async (before, after) => {
        const pick = await pickedStream(choice)
        held.turned(before, pick?.summary === after ? pick : undefined)
      },
    })

  return {
    play,
    /**
     * The stream that ran last, from its start; the picked replay when none ran yet, with the
     * newest pick, as Start. A wrong file picked since a run leaves the dump that passed to it, as
     * on the mGBA page (#165).
     */
    restart: () => play(held.last(), dumps.forRestart(held.last() !== undefined)),
    flip,
    /** Whether the other side of the shown replay starts the game again. */
    flipStarts: (): boolean => {
      const shown = view.shownReplay()
      return shown !== undefined && held.holds(shown)
    },
  }
}
