// The worker of the viewer (#35): one run of the game. It takes the page's start
// message, instantiates the module the page compiled (a refused memory gets its own line,
// failures.ts), writes the stream into the slot (refused if the slot's own header and
// replay-slot.json come from different builds) and calls AgbMain, which never returns. Each
// frame's sound goes into the audio ring (audio.ts), and each frame through the frame hook
// (game.ts), which blocks with Atomics.wait until the page allows the next one; a live battle's
// parts, close word and live block go through its channel there (live-channel.ts). The page ends a
// run by terminating the worker. No DOM; the e2e covers it, as it covers the page's other wiring.
import liveHeader from '../../../rom/gen3/include/replay_live.h?raw'
import header from '../../../rom/gen3/include/replay_progress.h?raw'
import slotHeader from '../../../rom/gen3/include/replay_slot.h?raw'
import readsHeader from '../../../rom/gen3/wasm/include/irv_wasm_read.h?raw'
import { readSlotHeaderLayout } from '../../patch/slot'
import { audioHandler } from './audio'
import { glueFailure, instantiateFailure, RETURNED, stopFailure, writeFailure } from './failures'
import { frameHandler, type GameModule, type ModuleHooks, writeStream } from './game'
import { readLiveLayout } from './live'
import { liveSide } from './live-channel'
import type { StartMessage, WorkerReport } from './messages'
import { readProgressLayout } from './progress'
import { readReadIds } from './reads'

/** Emscripten's hook for a module the host instantiates itself. */
type Instantiate = (
  imports: WebAssembly.Imports,
  receive: (instance: WebAssembly.Instance) => void,
) => object

type Factory = (hooks: ModuleHooks & { instantiateWasm: Instantiate }) => Promise<GameModule>

interface WorkerScope {
  onmessage: ((event: MessageEvent<StartMessage>) => void) | null
  postMessage(report: WorkerReport): void
}

const scope = self as unknown as WorkerScope
const report = (message: WorkerReport) => {
  scope.postMessage(message)
}

/** The module's factory, from its glue; none, with its report, when the glue does not load. */
async function loadFactory(glueUrl: string): Promise<Factory | undefined> {
  try {
    return ((await import(/* @vite-ignore */ glueUrl)) as { default: Factory }).default
  } catch (error) {
    report(glueFailure(error))
    return undefined
  }
}

async function run(start: StartMessage): Promise<void> {
  const factory = await loadFactory(start.glueUrl)
  if (factory === undefined) return
  const { live } = start.buffers
  const side =
    live === undefined
      ? undefined
      : liveSide(live, readLiveLayout(liveHeader), start.slot, readReadIds(readsHeader))
  const game: GameModule = await factory({
    irvFrame: frameHandler(() => game, start.buffers, readProgressLayout(header), side),
    irvAudio: audioHandler(() => game, start.buffers),
    print: (line) => {
      // eslint-disable-next-line no-console -- the game's own print lines, for the console
      console.log(`game: ${line}`)
    },
    printErr: (line) => {
      // eslint-disable-next-line no-console -- the game's own print lines, for the console
      console.warn(`game: ${line}`)
    },
    instantiateWasm: (imports, receive) => {
      void WebAssembly.instantiate(start.module, imports).then(receive, (error: unknown) => {
        report(instantiateFailure(error))
      })
      return {}
    },
  })
  try {
    writeStream(game, start.slot, start.stream, readSlotHeaderLayout(slotHeader))
  } catch (error) {
    report(writeFailure(error))
    return
  }
  report({ type: 'running' })
  game._AgbMain()
  report(RETURNED)
}

scope.onmessage = (event) => {
  scope.onmessage = null
  run(event.data).catch((error: unknown) => {
    report(stopFailure(error))
  })
}
