// A live run of the module without shared memory (#248): the page's own code for a frame in another
// site's page (src/web/wasm/own-thread.ts) plays the battle on Node's one thread. The browser's
// suspending API holds the game at each frame while the run's `step` reads the control words and
// the live channel as the page does, and the grant lets the next frame go. Node 24 has the API
// without a flag.
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'

import { readSlotHeaderLayout } from '../src/patch/slot.ts'
import { FRAME_BYTES, FRAME_HEIGHT, FRAME_WIDTH } from '../src/web/wasm/frame.ts'
import { readFrame } from '../src/web/wasm/frame-swap.ts'
import type { GameModule } from '../src/web/wasm/game.ts'
import { type GameStart, type GameThread, loadGlue } from '../src/web/wasm/game-run.ts'
import { createLiveShared, liveRoom, readLiveMirror } from '../src/web/wasm/live-channel.ts'
import { startOnPage } from '../src/web/wasm/own-thread.ts'
import { createShared, grant, holdKeys, readStatus } from '../src/web/wasm/protocol.ts'
import type { Frame } from './rom-shot-probes.ts'
import { SLOT_HEADER_PATH } from './rom-slot.ts'
import { type LiveHook, type LiveLayouts, passOn, sayFrame } from './wasm-run-hook.ts'

const slotLayout = () => readSlotHeaderLayout(readFileSync(SLOT_HEADER_PATH, 'utf8'))

/** The run's memory: plain buffers, as in a page without shared memory. */
function plainBuffers({ slot }: Pick<GameStart, 'slot'>, stream: Uint8Array) {
  const live = createLiveShared(liveRoom(slot, stream), 'plain')
  return { ...createShared(2, 'plain'), live }
}

/** The newest whole frame as the page reads it, without its alpha. */
function shot(control: Int32Array, frames: ArrayBufferLike): Frame {
  const rgba = new Uint8Array(FRAME_BYTES)
  readFrame(control, frames, rgba)
  const rgb = rgba.filter((_, at) => at % 4 !== 3)
  return { width: FRAME_WIDTH, height: FRAME_HEIGHT, rgb }
}

/** Plays `hook` until it is done, or throws the run's fault. Returns the frames it kept, by name. */
export async function playSuspended(
  place: Pick<GameStart, 'module' | 'glueUrl' | 'slot'>,
  hook: LiveHook,
  layouts: LiveLayouts,
  load: GameThread['load'] = loadGlue,
): Promise<ReadonlyMap<string, Frame>> {
  const buffers = plainBuffers(place, hook.stream)
  const control = new Int32Array(buffers.control)
  const kept = new Map<string, Frame>()
  let game: GameModule | undefined
  let failure: string | undefined
  // The checks of the parties read the module itself, which the page never does.
  const caught: GameThread['load'] = async (url) => {
    const factory = await load(url)
    return async (hooks) => (game = await factory(hooks))
  }
  const start = { ...place, stream: hook.stream, buffers }
  const host = startOnPage(start, { ...layouts, slot: slotLayout() }, caught)
  host.watch(({ line }) => {
    failure = line
  })
  let seen = 0
  /** The page's side of the game's newest frame, if it is a new one; true once the run is done. */
  const step = (): boolean => {
    const progress = readStatus(control)
    const { frame } = progress
    if (failure !== undefined) throw new Error(`after ${String(frame)} frames: ${failure}`)
    if (frame === seen || game === undefined) return false
    seen = frame
    sayFrame(frame, progress.done)
    const act = hook.step({ frame, mirror: readLiveMirror(buffers.live), progress }, game)
    for (const name of act.shots) kept.set(name, shot(control, buffers.frames))
    passOn(buffers.live, act)
    holdKeys(control, act.held)
    if (!act.done) grant(control, frame)
    return act.done
  }
  try {
    while (!step()) await setImmediate()
  } finally {
    host.stop()
  }
  // The stop ends AgbMain's promise; a game that hangs on keeps the run from its end.
  await host.ended
  return kept
}
