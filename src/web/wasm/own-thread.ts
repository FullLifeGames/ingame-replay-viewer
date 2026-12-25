// A run of the game on the page's own thread (#248), for a page without shared memory, such as a frame
// in another site's page. The module's frame import suspends the game (suspending.ts), so AgbMain
// waits on a promise at each frame (page-pace.ts) and the page draws, grants and writes parts over
// plain memory in between. The run is the worker's (game-run.ts), and so are its failures. DOM-free,
// so the Node run plays a battle through it (scripts/wasm-live-suspended.ts).
import { audioHandler, type SoundSink } from './audio.ts'
import type { FailedReport } from './failures.ts'
import {
  type GameLayouts,
  type GameStart,
  type GameThread,
  loadGlue,
  playGame,
} from './game-run.ts'
import type { FrameSteps } from './game.ts'
import { browserTurns, PagePace, RunStopped } from './page-pace.ts'
import { instantiateSuspending } from './suspending.ts'

/** The thread a run plays on, as its page sees it. */
export interface GameHost {
  /** Calls `failed` when the run fails, until its stop. */
  watch(failed: (report: FailedReport) => void): void
  /** Ends the run: no frame and no report comes after it. */
  stop(): void
}

/** The page's own thread as the run sees it. */
function pageThread(
  pace: PagePace,
  load: GameThread['load'],
  audio: GameThread['audio'],
): GameThread {
  let steps: FrameSteps | undefined
  let start = (): Promise<void> => Promise.reject(new Error('the module is not instantiated'))
  const wait = async (pixels: number): Promise<void> => {
    const frame = steps?.handOver(pixels)
    await pace.wait(frame)
    if (frame !== undefined) steps?.goOn()
  }
  return {
    load,
    frame: (given) => {
      steps = given
      return () => {
        throw new Error('the game handed over a frame that cannot wait')
      }
    },
    audio,
    instantiate: async (module, imports) => {
      const { instance, main } = await instantiateSuspending(module, imports, wait)
      start = main
      return instance
    },
    main: () => {
      if (pace.over) return Promise.reject(new RunStopped())
      return start()
    },
  }
}

/** For a run that nobody hears, as in Node. */
const UNHEARD: SoundSink = { push: () => undefined }

/** Starts a run on this thread; `ended` resolves once its game plays no more. */
export function startOnPage(
  start: GameStart,
  layouts: GameLayouts,
  load: GameThread['load'] = loadGlue,
  sink: SoundSink = UNHEARD,
): GameHost & { readonly ended: Promise<void> } {
  const turns = browserTurns()
  const pace = new PagePace(new Int32Array(start.buffers.control), turns)
  let failed: (report: FailedReport) => void = () => undefined
  const audio: GameThread['audio'] = (game) => audioHandler(game, start.buffers.control, sink)
  const ended = playGame(start, pageThread(pace, load, audio), layouts, (report) => {
    // A stopped run ends by RunStopped, which is no failure.
    if (!pace.over && report.type === 'failed') failed(report)
  })
  return {
    ended,
    watch: (listener) => {
      failed = listener
    },
    stop: () => {
      pace.stop()
      turns.close()
    },
  }
}
