// The viewer's presses that start a run (#35): Start, Restart, "Watch from the other side"
// (#215), and the turn's Go, Previous turn and Next turn (#217). Each waits for the module, the
// stream and the sound, and the newest press alone starts a run in place of the current one.
// main.ts and ../turn-row.ts wire the buttons to them; main.ts draws the run.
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
import { isOver, soundForNewRun, soundForPress } from './pause'
import { grant } from './protocol'
import { type Built, type Picked, type Run, startRun, watchRun } from './run'
import type { Runs } from './runs'
import { linkTurn, pastEnd } from '../turn-row'
import { pickAt, stepsRest, turnNow } from './turn-field'
import type { WasmView } from './view'

/**
 * A pick with the summary the list shows for it and the place it came from, which a failed run
 * reports (S5-11); the hook's own stream has neither.
 */
export type ListedPick = Picked & { readonly summary?: ReplaySummary; readonly place?: ReplayPlace }

/**
 * A run with the replay label of the replay it plays, for the status lines, its summary, and its
 * stream's length for the progress line. The hook's own stream has no summary: its id labels it.
 * `turn` is the turn it started at, 0 for the beginning, and `pick` the pick without that turn,
 * which Previous turn and Next turn go through again.
 */
export type NamedRun = Run & {
  readonly label: string
  readonly summary: ReplaySummary | undefined
  readonly streamBytes: number
  readonly turn: number
  readonly pick: ListedPick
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

/** What a press asks of the run it starts, beside its pick. */
export interface Ask {
  /** The turn to start at (#217), 0 for the beginning; a link on its way brings its own. */
  readonly turn?: number | undefined
  /** A jump: a run that stands paused hands its pause on. */
  readonly stays?: boolean
  /** Called once the run began, with the turn it starts at. */
  readonly began?: ((turn: number) => void) | undefined
}

/** A pick and the stream its run plays: the pick's own, or one that opens at `turn`. */
interface Opened {
  readonly pick: ListedPick
  readonly played: ListedPick
  readonly turn: number
}

/** Begins the run of `opened` in place of the current one, which it stops. */
function beginRun(
  { view, runs, audio }: Viewing,
  module: Built,
  { pick, played, turn }: Opened,
  { sound, stays }: { readonly sound: Sound; readonly stays: boolean },
): NamedRun {
  const { id, summary, place } = pick
  const before = runs.current
  const paused = stays && before !== undefined && !isOver(before) && before.clock.paused
  const run = Object.assign(startRun(module, played, view.speed(), sound), {
    label: summary?.label ?? id,
    summary,
    streamBytes: played.stream.length,
    turn,
    pick,
  })
  // Frame 1, the turn's first picture, shows and waits for Play.
  if (paused) grant(run.control, run.clock.pause(0))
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
  // The press opened the sound; under a paused run it rests, and a refusal changes nothing.
  if (paused) audio.suspend().catch(() => undefined)
  return run
}

/** What the presses take of the page: its picks and its dumps, beside what a run touches. */
interface Pressing extends Viewing {
  readonly choice: ReplayChoice
  readonly dumps: ReturnType<typeof dumpPicks<Built>>
}

/** The presses as one press leaves them for the next. */
interface Presses {
  readonly held: ReturnType<typeof heldReplay<ListedPick>>
  /** The turn of the newest press while it waits; the next step counts from it. */
  waiting: { turn: number } | undefined
}

/** The turn a press plays from: the one it asked for, else the one of the link it waited for. */
const turnOf = (ask: Ask, chosen: ListedPick, waited: boolean): number => {
  const { summary } = chosen
  const linked = waited && summary !== undefined ? linkTurn(summary) : undefined
  return ask.turn ?? linked ?? 0
}

/** Notes the turn of a press that waits, until a newer one comes or it ends. */
function waitsFor(presses: Presses, ask: Ask): NonNullable<Presses['waiting']> {
  const waiting = { turn: ask.turn ?? 0 }
  presses.waiting = waiting
  return waiting
}

/** Runs `stream` or the newest pick; a `stream` that settles to nothing starts no run. */
function launcher(page: Pressing, presses: Presses) {
  const { runs, audio, choice } = page
  return async (
    stream: ListedPick | Promise<ListedPick | undefined> | undefined,
    built: Promise<Built | undefined> | undefined,
    ask: Ask,
  ): Promise<string | StatusLine | undefined> => {
    const pressedAt = performance.now()
    const ticket = runs.nextPlay()
    const waited = choice.picking()
    const waiting = waitsFor(presses, ask)
    const picked = Promise.resolve(stream ?? pickedStream(choice)).then((pick) => {
      presses.held.aim(pick?.summary)
      // A link's turn shows with its pick: a flip takes it while this press still waits.
      if (pick !== undefined) waiting.turn = turnOf(ask, pick, waited)
      return pick
    })
    // Before the context resumes, a paused run's sound leaves the speakers (R39).
    const press = soundForPress(runs, ticket, audio)
    try {
      const [module, chosen, sound] = await Promise.all([built, picked, press.sound])
      if (module === undefined) throw new SessionError(PICK_DUMP)
      if (chosen === undefined && stream === undefined) throw new SessionError(PICK_REPLAY)
      // A later press came while this one waited; that one runs.
      if (chosen === undefined || !runs.isNewest(ticket)) return undefined
      const turn = turnOf(ask, chosen, waited)
      const played = pickAt(chosen, turn)
      // A turn past the end: the line, and the game plays on.
      if (typeof played === 'string') return played
      presses.held.ran(chosen)
      const opened = { pick: chosen, played, turn }
      const run = beginRun(page, module, opened, { sound, stays: ask.stays === true })
      run.pressedAt = pressedAt
      ask.began?.(turn)
      return runningLine(run, run)
    } finally {
      if (presses.waiting === waiting) presses.waiting = undefined
      void press.settle()
    }
  }
}

/**
 * The turn that Previous turn (-1) or Next turn (1) goes to: from a press that waits, else from the
 * run's turn. Undefined past the end that the waiting press already goes to.
 */
function stepTurn(run: NamedRun, waiting: number | undefined, by: 1 | -1): number | undefined {
  const turn = Math.max(0, (waiting ?? turnNow(run)) + by)
  const last = run.summary?.lastTurn ?? turn
  return waiting !== undefined && Math.min(turn, last) === waiting ? undefined : turn
}

/** The summary of the replay a press plays, where its pick is on hand. */
function onHand({ view, choice }: Pressing, stream?: ListedPick | Promise<unknown>) {
  if (stream === undefined) return choice.picking() ? undefined : view.shownReplay()
  return 'then' in stream ? undefined : stream.summary
}

/** The presses of the viewer that start a run. */
export function createPlays(page: Pressing) {
  const { view, runs, choice, dumps } = page
  const held = heldReplay<ListedPick>(() => runs.current)
  const presses: Presses = { held, waiting: undefined }
  const launch = launcher(page, presses)
  const play = (
    stream?: ListedPick | Promise<ListedPick | undefined>,
    built = dumps.get(),
    ask: Ask = {},
  ): Promise<string | StatusLine | undefined> => {
    // A turn past the end takes no press's place: a press that waits still runs.
    const line = pastEnd(onHand(page, stream), ask.turn ?? 0)
    if (line !== undefined) return Promise.resolve(line)
    return held.pressing(view.shownReplay(), () => launch(stream, built, ask))
  }

  /** The turn the game holds: a waiting press's, else the playing run's; 0 for none. */
  const heldTurn = (): number => {
    const run = runs.current
    const playing = run === undefined || isOver(run) ? 0 : turnNow(run)
    return presses.waiting?.turn ?? playing
  }

  /**
   * Watches the shown replay from the other side (#215). A run that plays it starts over at its
   * turn (#217), a paused one paused, at the speed the page shows; before turn 1 it starts over
   * from the beginning and plays. Otherwise Restart takes the new side along.
   */
  const flip = () =>
    flipSides(choice, view, {
      holds: held.holds,
      startAgain: (turned) => {
        const turn = heldTurn()
        return play(
          turned.then((same) => (same ? pickedStream(choice) : undefined)),
          dumps.forRestart(held.last() !== undefined),
          { turn, stays: turn > 0 },
        )
      },
      keep: async (before, after) => {
        const pick = await pickedStream(choice)
        held.turned(before, pick?.summary === after ? pick : undefined)
      },
    })

  return {
    play,
    /** Start: from the turn in the field, if it holds one. */
    start: (turn: number | undefined, began?: (turn: number) => void) =>
      play(undefined, dumps.get(), { turn, began }),
    /** Go: as Start at `turn`, and a pause stays. */
    jump: (turn: number, began?: (turn: number) => void) =>
      play(undefined, dumps.get(), { turn, began, stays: true }),
    /** Previous turn (-1) or Next turn (1) of the run on screen. */
    step: (by: 1 | -1): Promise<string | StatusLine | undefined> => {
      const run = runs.current
      if (run === undefined || stepsRest(run, view.shownReplay(), choice.picking())) {
        return Promise.resolve(undefined)
      }
      const turn = stepTurn(run, presses.waiting?.turn, by)
      if (turn === undefined) return Promise.resolve(undefined)
      return play(run.pick, dumps.forRestart(true), { turn, stays: true })
    },
    /** The turn of the newest press while it waits, from which the steps count. */
    waitingTurn: (): number | undefined => presses.waiting?.turn,
    /**
     * The stream that ran last, from its start; the picked replay when none ran yet, with the
     * newest pick, as Start. A wrong file picked since a run leaves the dump that passed to it, as
     * on the mGBA page (#165).
     */
    restart: () => play(held.last(), dumps.forRestart(held.last() !== undefined), { turn: 0 }),
    flip,
    /** Whether the other side of the shown replay starts the game again. */
    flipStarts: (): boolean => {
      const shown = view.shownReplay()
      return shown !== undefined && held.holds(shown)
    },
  }
}
