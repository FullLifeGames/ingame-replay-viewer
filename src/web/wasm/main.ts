// The viewer (#35): wires the controls of index.html. It rebuilds the module from
// the user's dump with the module patch, picks a test replay or loads one by link or ID and lists
// what the game does not show, as the emulator page does (replay-choice.ts, replay-view.ts), and
// runs the picked stream in a worker (run.ts). The page allows the worker's frames by the
// tick rule (clock.ts) and draws the newest whole frame (frame-swap.ts) on each animation
// frame. The game's sound goes from the worker through the audio ring to an audio worklet
// (audio.ts), at 1x and 2x; fast stays silent. Pause and the Space key hold the running replay
// and its sound until Play (pause.ts). Start, Go, Previous turn and Next turn play from a turn
// (#217, turn-field.ts); while a run goes there, the last picture stays. The dump stays in this tab.
import { dumpPicks } from '../dump-pick'
import { environmentProblem, startsModuleWorkers } from '../environment'
import { fetchJson } from '../fetch'
import { createReplayChoice, type ReplayChoice, type ReplaySummary } from '../replay-choice'
import { wireReplayFile, wireReplays } from '../replay-view'
import {
  BUILDING_LINE,
  BUILT_LINE,
  endedLine,
  openingProgressLine,
  panelText,
  progressHidden,
  progressLine,
  READY_LINE,
  type StatusLine,
} from '../status'
import { environmentLine, type PlayingGame } from '../visitor'
import { AudioOpener } from './audio-opener'
import { FRAME_HEIGHT, FRAME_WIDTH } from './frame'
import { readFrame } from './frame-swap'
import { stillOpening } from './opening'
import { isOver, type KeyPress, pauseButton, spaceToggles, togglePause } from './pause'
import { grant, readStatus, type Speed } from './protocol'
import { createPlays, type NamedRun } from './plays'
import { buildModule, hookStatus, openAudioContext, reachEnd, stopRun } from './run'
import { Runs } from './runs'
import { changeSpeed as changeRunSpeed } from './speed-change'
import { holdsStart, pressStart } from './start-press'
import { panelRun, stepsAt, stepsRest } from './turn-field'
import { findWasmView, type WasmView } from './view'

/** The animation-frame loop: grants the run its frames, draws the newest and shows the progress. */
function drawLoop(
  view: WasmView,
  runs: Runs<NamedRun>,
  choice: ReplayChoice,
  page: {
    readonly changeSpeed: (speed: Speed) => void
    /** The turn of a press that waits (plays.ts). */
    readonly waitingTurn: () => number | undefined
  },
): void {
  const context = view.canvas.getContext('2d')
  const image = new ImageData(FRAME_WIDTH, FRAME_HEIGHT)
  const draw = (now: number) => {
    requestAnimationFrame(draw)
    const run = runs.current
    // Before the run check, so a pick shows its names before the first Start.
    view.panel(panelText(view.shownReplay(), run && panelRun(run)))
    view.showPause(pauseButton(run))
    const steps = stepsAt(run, page.waitingTurn())
    view.restSteps(stepsRest(run, view.shownReplay(), choice.picking()), steps)
    if (run === undefined) return
    // A jump on its way to its turn: nothing is granted, and the last picture stays (#217). The
    // progress of the run it replaced goes; one that failed on the way says where.
    if (stillOpening(run, now)) {
      const hidden = progressHidden(run, view.shownReplay())
      view.progress(hidden ? '' : openingProgressLine(readStatus(run.control), run))
      return
    }
    // The clock grants from the frame the game reached, so a game that fell behind never races.
    const status = readStatus(run.control)
    grant(run.control, run.clock.allowed(now, status.frame))
    if (status.finished && run.finishedMs === undefined) {
      // At END fast gives way to 1x (speedAtEnd), and the speed control shows it.
      const speed = reachEnd(run, now)
      // The draw loop looks at the current run only, so a later Start never gets this line.
      view.status(endedLine(run.label, run.silence))
      if (speed !== run.clock.speed) {
        page.changeSpeed(speed)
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

/** The page's state and its actions; the view's events call them. */
function createViewer(view: WasmView) {
  const dumps = dumpPicks(buildModule)
  const choice = createReplayChoice(fetchJson)
  const runs = new Runs<NamedRun>(stopRun)
  const audio = new AudioOpener(openAudioContext)

  const changeSpeed = (speed: Speed) => {
    const run = runs.current
    if (run === undefined) return
    changeRunSpeed(run.control, run.clock, speed, performance.now())
  }
  const plays = createPlays({ view, runs, audio, choice, dumps })
  drawLoop(view, runs, choice, { changeSpeed, waitingTurn: plays.waitingTurn })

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
    ...plays,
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
 * Runs a press on Start, Restart or Go, or on "Watch from the other side" while the game starts
 * over. Once its run begins and the focus still sits on the pressed element, or on no element since
 * Start was disabled during the wait, the focus moves to Pause, so Space pauses the run instead of
 * starting it over (S5-17). `ran` tells a line that started no run, a turn past the end.
 */
function playFrom(
  view: WasmView,
  pressed: Element | null,
  play: () => Promise<string | StatusLine | undefined>,
  ran = (): boolean => true,
): void {
  const held = document.activeElement === pressed
  act(view, async () => {
    const line = await play()
    const now = document.activeElement
    const kept = now === pressed || now === null || now === document.body
    if (line !== undefined && ran() && held && kept) view.focusPause()
    return line
  })
}

/**
 * A press that plays from the number in the turn field, which empties once its run began. A turn
 * past the end stays there.
 */
function playField(
  view: WasmView,
  pressed: Element | null,
  play: (
    turn: number | undefined,
    began: (turn: number) => void,
  ) => Promise<string | StatusLine | undefined>,
): void {
  const { text, turn } = view.typedTurn()
  let ran = false
  const began = (at: number) => {
    ran = true
    view.takeTurn(text, at)
  }
  playFrom(
    view,
    pressed,
    () => play(turn, began),
    () => ran,
  )
}

/** The turn row (#217): Enter and Go play from the field, the steps keep the focus. */
function wireTurns(viewer: Viewer, view: WasmView): void {
  // Go past the end: the browser answers at the field, and the status line says why (#242).
  view.sayPastEnd(view.shownReplay, view.status)
  view.turnForm.addEventListener('submit', (event) => {
    event.preventDefault()
    // Enter in the field submits too, so the focused element is the one the press came from.
    playField(view, document.activeElement, (turn, began) =>
      turn === undefined ? Promise.resolve(undefined) : viewer.jump(turn, began),
    )
  })
  view.previousTurn.addEventListener('click', () => {
    act(view, () => viewer.step(-1))
  })
  view.nextTurn.addEventListener('click', () => {
    act(view, () => viewer.step(1))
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
    if (holdsStart(view.turnField.validity)) {
      view.turnField.reportValidity()
      return
    }
    playField(view, view.start, (turn, began) =>
      pressStart(view.start, () => viewer.start(turn, began), event.detail),
    )
  })
  view.restart.addEventListener('click', () => {
    playFrom(view, view.restart, () => viewer.restart())
  })
  view.flip.addEventListener('click', () => {
    // A run that starts again takes the focus to Pause, as after Start (S5-17).
    if (viewer.flipStarts()) playFrom(view, view.flip, viewer.flip)
    else act(view, viewer.flip)
  })
  wireTurns(viewer, view)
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
      // `opening` is for a stream that opens at a turn (src/gen3/jump/).
      play: (id: string, bytes: number[], opening?: number) =>
        viewer.play({ id, stream: Uint8Array.from(bytes), opening }),
      status: viewer.status,
    },
  })
} else {
  view.showOnly(environmentLine(problem, location))
}
