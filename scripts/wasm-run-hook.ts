// The frame hook of a module run with a live stream (#192, #194): the page's side of the live
// channel (src/web/wasm/live-channel.ts) in one process with the module. The module holds its
// thread inside _AgbMain, so after each frame the run's `step` sees the live block and the progress
// and answers what the page does before the next one: the keys held, a close word, the next part,
// the frames to keep. The child prints the frame line that its parent's watch reads
// (wasm-run-child.ts).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'

import type { SpeciesFix } from '../src/gen3/stream/format.ts'
import { writeKeyInput } from '../src/web/wasm/keys.ts'
import { type LiveLayout, readLiveLayout } from '../src/web/wasm/live.ts'
import {
  appendPart,
  askClose,
  createLiveShared,
  type LiveMirror,
  type LiveSide,
  liveRoom,
  liveSide,
  readLiveMirror,
} from '../src/web/wasm/live-channel.ts'
import {
  type Progress,
  type ProgressLayout,
  readProgress,
  readProgressLayout,
} from '../src/web/wasm/progress.ts'
import { type ReadIds, readReadIds } from '../src/web/wasm/reads.ts'
import { ROM_DIR } from './rom-config.ts'
import type { Frame } from './rom-shot-probes.ts'
import { PROGRESS_HEADER_PATH } from './rom-shot-run.ts'
import { type GameModule, type ModuleHooks, readFrame, writeStream } from './wasm-run.ts'
import { FRAME_LINE_EVERY, frameLine } from './wasm-run-progress.ts'
import { ModuleTrap } from './wasm-run-report.ts'

export type ModuleFactory = (hooks: ModuleHooks) => Promise<GameModule>

export interface LiveLayouts {
  readonly progress: ProgressLayout
  readonly live: LiveLayout
  /** The ids of what the module reads for the host (irv_wasm_read.h). */
  readonly reads: ReadIds
}

export function readLiveLayouts(): LiveLayouts {
  return {
    progress: readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8')),
    live: readLiveLayout(readFileSync(join(ROM_DIR, 'include', 'replay_live.h'), 'utf8')),
    reads: readReadIds(readFileSync(join(ROM_DIR, 'wasm', 'include', 'irv_wasm_read.h'), 'utf8')),
  }
}

/** What the run sees after a frame. */
export interface FrameView {
  readonly frame: number
  readonly mirror: LiveMirror
  readonly progress: Progress
}

/** What the page does before the next frame. */
export interface Act {
  held: number
  close?: number
  append?: Uint8Array
  /** The foe's species that `append` corrects (#251). */
  species?: readonly SpeciesFix[]
  shots: string[]
  done: boolean
}

/** A run's side of the hook: the stream the slot holds at the start, and its answer to a frame. */
export interface LiveHook {
  readonly stream: Uint8Array
  readonly step: (view: FrameView, game: GameModule) => Act
}

// Thrown from the frame import to end AgbMain; an object, never a number (wasm-run.ts).
class Stop extends Error {
  override name = 'Stop'
}

interface Running {
  live?: { channel: ArrayBufferLike; side: LiveSide }
  failure?: Error
  frame: number
}

const gameLine = (line: string) => process.stderr.write(`game: ${line}\n`)

/** Prints the frame line for the parent's watch, every FRAME_LINE_EVERY frames. */
export function sayFrame(frame: number, done: number): void {
  if (frame % FRAME_LINE_EVERY === 0) process.stderr.write(`${frameLine(frame, done)}\n`)
}

/** The close word and the next part of `act`, into the channel. */
export function passOn(channel: ArrayBufferLike, act: Act): void {
  if (act.close !== undefined) askClose(channel, act.close)
  if (act.append !== undefined) appendPart(channel, act.append, act.species)
}

/** One frame of the page's side: the run's act for the next frame, through the channel. */
function pageFrame(game: GameModule, run: Running, hook: LiveHook, layout: ProgressLayout): Act {
  const { live, frame } = run
  if (live === undefined) throw new Stop()
  live.side.beforeTick(game)
  const progress = readProgress(game.HEAPU8, game._IrvWasm_Progress(), layout)
  sayFrame(frame, progress.done)
  const act = hook.step({ frame, mirror: readLiveMirror(live.channel), progress }, game)
  passOn(live.channel, act)
  writeKeyInput(game.HEAPU16, act.held)
  live.side.afterTick(game)
  return act
}

/**
 * Plays `hook` in a fresh module until it is done, or throws the run's fault. Returns the frames it
 * kept, by name.
 */
export async function playHook(
  factory: ModuleFactory,
  hook: LiveHook,
  layouts: LiveLayouts,
): Promise<ReadonlyMap<string, Frame>> {
  const frames = new Map<string, Frame>()
  const run: Running = { frame: 0 }
  const game: GameModule = await factory({
    irvAudio: () => undefined,
    irvFrame: (pixels) => {
      run.frame++
      try {
        const act = pageFrame(game, run, hook, layouts.progress)
        for (const name of act.shots) frames.set(name, readFrame(game.HEAPU16, pixels))
        if (act.done) throw new Stop()
      } catch (error) {
        if (!(error instanceof Stop))
          run.failure =
            error instanceof Error ? error : new Error('the frame hook failed', { cause: error })
        throw new Stop()
      }
    },
    print: gameLine,
    printErr: gameLine,
  })
  const slot = writeStream(game, hook.stream)
  const channel = createLiveShared(liveRoom(slot, hook.stream))
  run.live = { channel, side: liveSide(channel, layouts.live, slot, layouts.reads) }
  writeKeyInput(game.HEAPU16, 0)
  try {
    game._AgbMain()
  } catch (error) {
    if (!(error instanceof Stop)) throw new ModuleTrap(run.frame, error)
    if (run.failure !== undefined) throw run.failure
    return frames
  }
  throw new Error(`AgbMain returned after ${String(run.frame)} frames`)
}

function png({ width, height, rgb }: Frame): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(type, 4, 'ascii')
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0)
    return Buffer.concat([head, data, sum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2], 8)
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++)
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1)
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** Writes a run's frames into `dir` as PNG, which stays out of the tracked tree. */
export function writeFrames(dir: string, frames: ReadonlyMap<string, Frame>): void {
  mkdirSync(dir, { recursive: true })
  for (const [name, frame] of frames) writeFileSync(join(dir, `${name}.png`), png(frame))
}
