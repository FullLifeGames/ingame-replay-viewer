// The Emerald page's game (#193): one run of the module with the live channel of a battle, behind
// the player's `GameChannel`. The run begins when the player hands it the stream's first part;
// the player writes parts and the close word at any time, and reads the live block as the worker
// mirrored it after the last frame (live-channel.ts).
import {
  appendPart,
  askClose,
  createLiveShared,
  liveRoom,
  type LiveMirror,
  type LiveParties,
  readLiveMirror,
  readLiveOutcome,
  readLiveParties,
} from '../wasm/live-channel'
import type { Sound } from '../wasm/audio-opener'
import { RunFailure } from '../wasm/failures'
import { memoryOf, wayHere } from '../wasm/module-way'
import { readOpening, readStatus } from '../wasm/protocol'
import type { Outcome } from '../wasm/reads'
import { type Built, type Run, startRun, stopRun, watchRun } from '../wasm/run'
import type { GameChannel } from './emerald-parts'
import { EMERALD } from './emerald-words'
import { gameOver } from './game-over'

/** The live block before the worker's first frame. */
const IDLE_MIRROR: LiveMirror = {
  menu: 0,
  state: 'idle',
  end: 'none',
  slot: 0,
  gimmick: false,
  target: 0,
}

export interface RunChannelDeps {
  readonly built: Built
  /** The page's sound when the run begins: open once the player pressed Join my battle. */
  readonly sound: () => Sound
  /** A run that failed. */
  readonly failed: (failure: RunFailure) => void
}

/** The player's channel for `built`, and the run it starts. */
export function runChannel({ built, sound, failed }: RunChannelDeps) {
  let live: ArrayBufferLike | undefined
  let run: Run | undefined
  let refused = false
  const channel: GameChannel = {
    start: (stream, opening) => {
      // The buffer exists before the run does, since the player appends again at once.
      live = createLiveShared(liveRoom(built.slot, stream), memoryOf(wayHere()))
      run = startRun(built, { id: 'live', stream, live, opening }, '1x', sound())
      watchRun(run, failed)
    },
    opening: () => run !== undefined && readOpening(run.control) > 0,
    played: () => (run === undefined ? 0 : readStatus(run.control).done),
    append: (part) => {
      if (live !== undefined) appendPart(live, part)
    },
    close: (menu) => {
      if (live !== undefined) askClose(live, menu)
    },
    mirror: () => (live === undefined ? IDLE_MIRROR : readLiveMirror(live)),
    finished: () => {
      if (run === undefined || !gameOver(run)) return false
      // A refused part leaves the game on its refusal screen: that is a failed run, told once.
      if (!refused && run.failure === undefined && readStatus(run.control).error !== 0) {
        refused = true
        run.failure = EMERALD.refused
        failed(new RunFailure({ kind: 'stopped', line: EMERALD.refused }))
      }
      return true
    },
  }
  return {
    channel,
    run: (): Run | undefined => run,
    outcome: (): Outcome => (live === undefined ? 'none' : readLiveOutcome(live)),
    parties: (): LiveParties | undefined =>
      live === undefined ? undefined : readLiveParties(live),
    stop: (): void => {
      if (run !== undefined) stopRun(run)
    },
  }
}
