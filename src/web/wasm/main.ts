// The viewer (#35): wires the controls of index.html. It rebuilds the module from
// the user's dump with the module patch, picks a test replay or loads one by link or ID and lists
// what the game does not show, as the emulator page does (replay-choice.ts, replay-view.ts), and
// runs the picked stream in a worker (run.ts). The page allows the worker's frames by the
// tick rule (clock.ts) and draws the newest whole frame (frame-swap.ts) on each animation
// frame. The game's sound goes from the worker through the audio ring to an audio worklet
// (audio.ts), at 1x and 2x; fast stays silent. Pause and the Space key hold the running replay
// and its sound until Play (pause.ts). The dump stays in this tab.
import { dumpPicks } from '../dump-pick'
import { environmentProblem, startsModuleWorkers } from '../environment'
import { fetchJson } from '../fetch'
import {
  createReplayChoice,
  PICK_DUMP,
  PICK_REPLAY,
  type ReplayChoice,
  type ReplayPlace,
  type ReplaySummary,
  SessionError,
} from '../replay-choice'
import { wireReplayFile, wireReplays } from '../replay-view'
import {
  BUILDING_LINE,
  BUILT_LINE,
  endedLine,
  panelText,
  progressHidden,
  progressLine,
  READY_LINE,
  runningLine,
  type StatusLine,
} from '../status'
import { environmentLine, type PlayingGame } from '../visitor'
import { AudioOpener, type Sound } from './audio-opener'
import { FRAME_HEIGHT, FRAME_WIDTH } from './frame'
import { readFrame } from './frame-swap'
import {
  isOver,
  type KeyPress,
  pauseButton,
  soundForNewRun,
  soundForPress,
  spaceToggles,
  togglePause,
} from './pause'
import { grant, readStatus, type Speed } from './protocol'
import {
  type Built,
  buildModule,
  hookStatus,
  type Picked,
  reachEnd,
  type Run,
  openAudioContext,
  startRun,
  stopRun,
  watchRun,
} from './run'
import { Runs } from './runs'
import { changeSpeed as changeRunSpeed } from './speed-change'
import { pressStart } from './start-press'
import { findWasmView, type WasmView } from './view'

/**
 * A pick with the summary the list shows for it and the place it came from, which a failed run
 * reports (S5-11); the hook's own stream has neither.
 */
type ListedPick = Picked & { readonly summary?: ReplaySummary; readonly place?: ReplayPlace }

/**
 * A run with the replay label of the replay it plays, for the status lines, its summary, and its
 * stream's length for the progress line. The hook's own stream has no summary: its id labels it.
 */
type NamedRun = Run & {
  readonly label: string
  readonly summary: ReplaySummary | undefined
  readonly streamBytes: number
}

/** The animation-frame loop: grants the run its frames, draws the newest and shows the progress. */
function drawLoop(view: WasmView, runs: Runs<NamedRun>, changeSpeed: (speed: Speed) => void): void {
  const context = view.canvas.getContext('2d')
  const image = new ImageData(FRAME_WIDTH, FRAME_HEIGHT)
  const draw = (now: number) => {
    requestAnimationFrame(draw)
    const run = runs.current
    // Before the run check, so a pick shows its names before the first Start.
    view.panel(
      panelText(
        view.shownReplay(),
        run && { summary: run.summary, turn: readStatus(run.control).turn },
      ),
    )
    view.showPause(pauseButton(run))
    if (run === undefined) return
    // The clock grants from the frame the game reached, so a game that fell behind never races.
    const status = readStatus(run.control)
    grant(run.control, run.clock.allowed(now, status.frame))
    if (status.finished && run.finishedMs === undefined) {
      // At END fast gives way to 1x (speedAtEnd), and the speed control shows it.
      const speed = reachEnd(run, now)
      // The draw loop looks at the current run only, so a later Start never gets this line.
      view.status(endedLine(run.label, run.silence))
      if (speed !== run.clock.speed) {
        changeSpeed(speed)
        view.showSpeed(speed)
      }
    }
    readFrame(run.control, run.frames, image.data)
    context?.putImageData(image, 0, 0)
    view.progress(progressHidden(run, view.shownReplay()) ? '' : progressLine(status, run))
  }
  requestAnimationFrame(draw)
  // A hidden tab gets no animation frame, so the game pauses; back in view, it goes on from there.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') runs.current?.clock.resume(performance.now())
  })
}

/** The game of the current run while it plays: not once it failed or reached END, which it tells. */
const playingGame = (run: NamedRun | undefined): PlayingGame | undefined =>
  run === undefined || isOver(run) ? undefined : { replay: run.label, tellsEnd: true }

/**
 * Pauses or plays the current run. Resolves with the line for a refused resume while that run is
 * still the current one (#69) and the page shows its pick, `shown` (#90).
 */
function toggleCurrent(
  runs: Runs<NamedRun>,
  audio: AudioOpener,
  shown: ReplaySummary | undefined,
): Promise<StatusLine | undefined> {
  const run = runs.current
  return togglePause(run, audio, performance.now(), shown).then((line) =>
    runs.current === run ? line : undefined,
  )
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

/** The page's state and its actions; the view's events call them. */
function createViewer(view: WasmView) {
  const dumps = dumpPicks(buildModule)
  let last: ListedPick | undefined
  const choice = createReplayChoice(fetchJson)
  const runs = new Runs<NamedRun>(stopRun)
  const audio = new AudioOpener(openAudioContext)

  const changeSpeed = (speed: Speed) => {
    const run = runs.current
    if (run === undefined) return
    changeRunSpeed(run.control, run.clock, speed, performance.now())
  }
  drawLoop(view, runs, changeSpeed)

  const play = async (
    stream?: ListedPick,
    built = dumps.get(),
  ): Promise<StatusLine | undefined> => {
    const ticket = runs.nextPlay()
    const picked = stream ?? pickedStream(choice)
    // Before the context resumes, a paused run's sound leaves the speakers (R39).
    const press = soundForPress(runs, ticket, audio)
    try {
      const [module, chosen, sound] = await Promise.all([built, picked, press.sound])
      if (module === undefined) throw new SessionError(PICK_DUMP)
      if (chosen === undefined) throw new SessionError(PICK_REPLAY)
      // A later Start or Restart came while this one waited; that one runs.
      if (!runs.isNewest(ticket)) return undefined
      last = chosen
      const run = beginRun({ view, runs, audio }, module, chosen, sound)
      return runningLine(run, run)
    } finally {
      void press.settle()
    }
  }

  return {
    // The build starts at the pick, so a Start during the read waits for it too. A run that
    // started meanwhile keeps its line, and so does a newer pick, even when this one fails (#165).
    pickDump: async (dump: Blob) => {
      const mark = runs.mark()
      const module = await dumps.pick(dump)
      return module === undefined || runs.startedSince(mark) ? undefined : BUILT_LINE
    },
    /** True once the newest dump's module is built, so that Start plays the pick (#129). */
    dumpReady: dumps.ready,
    pickTestReplay: choice.pickTestReplay,
    loadReplay: choice.loadReplay,
    loadFile: choice.loadFile,
    /** A failed pick says that this game plays on (#69). */
    playing: () => playingGame(runs.current),
    play,
    /**
     * The stream that ran last, from its start; the picked replay when none ran yet, with the
     * newest pick, as Start. A wrong file picked since a run leaves the dump that passed to it, as
     * on the mGBA page (#165).
     */
    restart: () => play(last, dumps.forRestart(last !== undefined)),
    changeSpeed,
    /** Pauses or plays the current run; the sound's call runs inside the caller's event. */
    togglePause: () => toggleCurrent(runs, audio, view.shownReplay()),
    spaceToggles: (press: KeyPress) => spaceToggles(press, runs.current),
    /** The test hook of e2e/wasm-play.spec.ts: the run's status, its sound and the run counts. */
    status: () =>
      runs.current === undefined ? undefined : { ...hookStatus(runs.current), runs: runs.counts },
  }
}

type Viewer = ReturnType<typeof createViewer>

/** Runs a handler's work; its line or its failure's visitor line becomes the status line. */
function act(view: WasmView, work: () => Promise<string | StatusLine | undefined>): void {
  work().then(
    (line) => {
      if (line !== undefined) view.status(line)
    },
    (error: unknown) => {
      view.failure(error)
    },
  )
}

/**
 * The Pause button and the Space key (#57). Both call the toggle in their own event, with no
 * `act`, so the sound resumes inside it. A refused resume on Play shows the line that the game
 * plays on without sound (#69); a refused suspend shows none (S5-16). The clock holds or plays the
 * game either way, and the next press asks the audio again.
 */
function wirePause(viewer: Viewer, view: WasmView): void {
  const toggle = () => {
    void viewer.togglePause().then((line) => {
      if (line !== undefined) view.status(line)
    })
  }
  view.pause.addEventListener('click', toggle)
  document.addEventListener('keydown', (event) => {
    if (!viewer.spaceToggles(event)) return
    toggle()
    // The page does not scroll on the Space that toggled.
    event.preventDefault()
  })
}

/**
 * Runs a press on Start or Restart. Once its run begins and the focus still sits on the button, or
 * on no element since Start was disabled during the wait, the focus moves to Pause, so Space
 * pauses the run instead of starting it over (S5-17).
 */
function playFrom(
  view: WasmView,
  button: HTMLButtonElement,
  play: () => Promise<StatusLine | undefined>,
): void {
  const held = document.activeElement === button
  act(view, async () => {
    const line = await play()
    const now = document.activeElement
    const kept = now === button || now === null || now === document.body
    if (line !== undefined && held && kept) view.focusPause()
    return line
  })
}

function wire(viewer: Viewer, view: WasmView): void {
  view.dump.addEventListener('change', () => {
    const file = view.dump.files?.[0]
    if (file === undefined) return
    view.status(BUILDING_LINE)
    act(view, () => viewer.pickDump(file))
  })
  // Start stays disabled from its click until the run begins or fails (#69); a double click's
  // second click plays nothing (#90).
  view.start.addEventListener('click', (event) => {
    playFrom(view, view.start, () => pressStart(view.start, viewer.play, event.detail))
  })
  view.restart.addEventListener('click', () => {
    playFrom(view, view.restart, () => viewer.restart())
  })
  wirePause(viewer, view)
  view.onSpeed((speed) => {
    viewer.changeSpeed(speed)
  })
  wireReplays(viewer, view)
  wireReplayFile(viewer, view)
}

const view = findWasmView()
// The probe's URL loads nothing: the browser reads the options first (web.dev's check).
const moduleWorkers = startsModuleWorkers(
  typeof Worker === 'undefined' ? undefined : (options) => new Worker('blob://', options),
)
const problem = environmentProblem(
  { isSecureContext, crossOriginIsolated, moduleWorkers },
  'the game',
)
if (problem === undefined) {
  const viewer = createViewer(view)
  wire(viewer, view)
  view.status(READY_LINE)
  // The e2e plays a stream of its own (the hand-made battle) and reads the run's status.
  Object.assign(window, {
    irvWasmViewer: {
      play: (id: string, bytes: number[]) => viewer.play({ id, stream: Uint8Array.from(bytes) }),
      status: viewer.status,
    },
  })
} else {
  view.showOnly(environmentLine(problem, location))
}
