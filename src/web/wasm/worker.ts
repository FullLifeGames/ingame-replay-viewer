// The worker of the viewer (#35): one run of the game (game-run.ts) on a thread of its own. It takes
// the page's start message, and at each frame it blocks with Atomics.wait until the page allows the
// next one. Each frame's sound goes into the audio ring (audio.ts). The page ends a run by
// terminating the worker. No DOM; the e2e covers it, as it covers the page's other wiring.
import { audioHandler } from './audio'
import { blockingFrame } from './game'
import { type GameReport, type GameThread, loadGlue, playGame } from './game-run'
import { gameLayouts } from './layouts'
import type { StartMessage } from './messages'
import type { RunBuffers } from './protocol'
import { AudioRing } from './ring'

interface WorkerScope {
  onmessage: ((event: MessageEvent<StartMessage>) => void) | null
  postMessage(report: GameReport): void
}

const scope = self as unknown as WorkerScope

const workerThread = (buffers: RunBuffers): GameThread => ({
  load: loadGlue,
  frame: (steps) => blockingFrame(steps, new Int32Array(buffers.control)),
  audio: (game) => audioHandler(game, buffers.control, new AudioRing(buffers.audio)),
  instantiate: (module, imports) => WebAssembly.instantiate(module, imports),
  main: (game) => {
    game._AgbMain()
    return Promise.resolve()
  },
})

scope.onmessage = ({ data }) => {
  scope.onmessage = null
  void playGame(data, workerThread(data.buffers), gameLayouts(), (report) => {
    scope.postMessage(report)
  })
}
