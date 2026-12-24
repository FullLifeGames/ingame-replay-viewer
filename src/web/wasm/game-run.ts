// One run of the game, whichever thread it plays on (#35, #248): the module's glue loaded, the module
// the page compiled instantiated (a refused memory gets its own line, failures.ts), the stream
// written into the slot (refused if the slot's own header and replay-slot.json come from different
// builds) and AgbMain called, which never returns. Each frame's sound goes to the thread's sound hook
// and each frame through the frame hook (game.ts), which waits until the page allows the next one; a
// live battle's parts, close word and live block go through its channel there (live-channel.ts).
// worker.ts and own-thread.ts say how their thread waits. DOM-free.
import type { SlotDescription, SlotHeaderLayout } from '../../patch/slot.ts'
import {
  type FailedReport,
  glueFailure,
  instantiateFailure,
  RETURNED,
  stopFailure,
  writeFailure,
} from './failures.ts'
import {
  type FrameSteps,
  frameSteps,
  type GameModule,
  type ModuleHooks,
  writeStream,
} from './game.ts'
import type { LiveLayout } from './live.ts'
import { liveSide } from './live-channel.ts'
import type { ProgressLayout } from './progress.ts'
import type { RunBuffers } from './protocol.ts'
import type { ReadIds } from './reads.ts'

/** Emscripten's hook for a module the host instantiates itself. */
type Instantiate = (
  imports: WebAssembly.Imports,
  receive: (instance: WebAssembly.Instance) => void,
) => object

/** The module's factory, the default export of its glue. */
export type ModuleFactory = (
  hooks: ModuleHooks & { instantiateWasm: Instantiate },
) => Promise<GameModule>

/** What a run starts from. */
export interface GameStart {
  /** The module, compiled by the page from the dump and the patch. */
  readonly module: WebAssembly.Module
  /** The absolute URL of the Emscripten glue, /wasm/irv-emerald.js. */
  readonly glueUrl: string
  readonly stream: Uint8Array
  /** replay-slot.json of the ROM build: the same slot layout as in the module. */
  readonly slot: SlotDescription
  readonly buffers: RunBuffers
}

/** The layouts of the game's own blocks, read from our C headers. */
export interface GameLayouts {
  readonly progress: ProgressLayout
  readonly live: LiveLayout
  readonly reads: ReadIds
  readonly slot: SlotHeaderLayout
}

/** What a run tells its page. Frames and progress go through the buffers. */
export type GameReport = { readonly type: 'running' } | FailedReport

/** What the two threads do apart. */
export interface GameThread {
  /** The glue's factory. */
  readonly load: (glueUrl: string) => Promise<ModuleFactory>
  /** The frame hook: the steps of a frame with the thread's wait between them. */
  readonly frame: (steps: FrameSteps) => ModuleHooks['irvFrame']
  readonly audio: (game: () => GameModule) => ModuleHooks['irvAudio']
  readonly instantiate: (
    module: WebAssembly.Module,
    imports: WebAssembly.Imports,
  ) => Promise<WebAssembly.Instance>
  /** Calls AgbMain: it ends by a throw. */
  readonly main: (game: GameModule) => Promise<void>
}

/** Loads the glue from its address. */
export const loadGlue = async (glueUrl: string): Promise<ModuleFactory> =>
  ((await import(/* @vite-ignore */ glueUrl)) as { default: ModuleFactory }).default

/** The game's own print lines, for the console. */
const PRINT: Pick<ModuleHooks, 'print' | 'printErr'> = {
  print: (line) => {
    // eslint-disable-next-line no-console -- the game's own print lines, for the console
    console.log(`game: ${line}`)
  },
  printErr: (line) => {
    // eslint-disable-next-line no-console -- the game's own print lines, for the console
    console.warn(`game: ${line}`)
  },
}

/** The frame's steps for `start`, with the live side of a battle that has a channel. */
function stepsOf(game: () => GameModule, { buffers, slot }: GameStart, layouts: GameLayouts) {
  const { live } = buffers
  const side = live && liveSide(live, layouts.live, slot, layouts.reads)
  return frameSteps(game, buffers, layouts.progress, side)
}

/** Instantiates the module and writes the stream; undefined once it told `report` why not. */
async function prepare(
  start: GameStart,
  thread: GameThread,
  layouts: GameLayouts,
  report: (message: GameReport) => void,
): Promise<GameModule | undefined> {
  let factory: ModuleFactory
  try {
    factory = await thread.load(start.glueUrl)
  } catch (error) {
    report(glueFailure(error))
    return undefined
  }
  const game: GameModule = await factory({
    irvFrame: thread.frame(stepsOf(() => game, start, layouts)),
    irvAudio: thread.audio(() => game),
    ...PRINT,
    instantiateWasm: (imports, receive) => {
      void thread.instantiate(start.module, imports).then(receive, (error: unknown) => {
        report(instantiateFailure(error))
      })
      return {}
    },
  })
  try {
    writeStream(game, start.slot, start.stream, layouts.slot)
  } catch (error) {
    report(writeFailure(error))
    return undefined
  }
  return game
}

/** Plays `start` on `thread` until the game ends or fails, and tells `report` how it goes. */
export async function playGame(
  start: GameStart,
  thread: GameThread,
  layouts: GameLayouts,
  report: (message: GameReport) => void,
): Promise<void> {
  try {
    const game = await prepare(start, thread, layouts, report)
    if (game === undefined) return
    report({ type: 'running' })
    await thread.main(game)
    report(RETURNED)
  } catch (error) {
    report(stopFailure(error))
  }
}
