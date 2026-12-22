// The module's side of `npm run wasm:jump` (#217): plays a stream in a fresh module and keeps what
// it shows and holds on the first frame of the ops asked for.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeKeyInput } from '../src/web/wasm/keys.ts'
import {
  type Progress,
  type ProgressLayout,
  readProgress,
  readProgressLayout,
} from '../src/web/wasm/progress.ts'
import { type ReadIds, readMon, readReadIds } from '../src/web/wasm/reads.ts'
import { ROM_DIR } from './rom-config.ts'
import { FRAME_HEIGHT, FRAME_WIDTH } from '../src/web/wasm/frame.ts'
import { PROGRESS_HEADER_PATH } from './rom-shot-run.ts'
import { type Moment, type Parties, soundsPlaying } from './wasm-jump-compare.ts'
import { type GameModule, STALL_FRAMES, writeStream } from './wasm-run.ts'
import type { ModuleFactory } from './wasm-run-hook.ts'
import { FRAME_LINE_EVERY, frameLine } from './wasm-run-progress.ts'
import { ModuleTrap } from './wasm-run-report.ts'
import { SoundLog } from './wasm-run-sound.ts'

export interface Layouts {
  readonly progress: ProgressLayout
  readonly reads: ReadIds
}

export const readLayouts = (): Layouts => ({
  progress: readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8')),
  reads: readReadIds(readFileSync(join(ROM_DIR, 'wasm', 'include', 'irv_wasm_read.h'), 'utf8')),
})

export interface Played {
  /** The moments of the ops asked for, by the op's index. */
  readonly moments: ReadonlyMap<number, Moment>
  /** The time from the call to the first frame of an op, in milliseconds. */
  readonly msAt: ReadonlyMap<number, number>
  /** The time until the module stood ready to run. */
  readonly readyMs: number
  readonly sound: SoundLog
  /** The frames on which a cry sounds. */
  readonly crying: ReadonlySet<number>
}

// Thrown from the frame import to end AgbMain; an object, never a number (wasm-run.ts).
class Stop extends Error {
  override name = 'Stop'
}

const SLOTS = [0, 1, 2, 3, 4, 5]

const readParties = (game: GameModule, ids: ReadIds): Parties => ({
  near: SLOTS.map((slot) => readMon(game, ids, 'near', slot)),
  far: SLOTS.map((slot) => readMon(game, ids, 'far', slot)),
})

/** The ops the interpreter starts, each on its first frame, and the end of the run. */
class OpWatch {
  frame = 0
  failure: Error | undefined
  private next = 0
  private changedAt = 0
  private done = -1
  private readonly last: number

  constructor(last: number) {
    this.last = last
  }

  /** The ops that start on this frame; `ended` once the last one has. */
  step({ playing, done, error, finished }: Progress): { starts: number[]; ended: boolean } {
    this.frame++
    if (error !== 0) this.failure = new Error(`the module refuses the stream, ${String(error)}`)
    if (done !== this.done) [this.done, this.changedAt] = [done, this.frame]
    if (this.frame - this.changedAt >= STALL_FRAMES) {
      this.failure = new Error(`the module stands still in op ${String(done)}`)
    }
    const starts: number[] = []
    while (playing && this.next <= done) starts.push(this.next++)
    return { starts, ended: finished || this.next > this.last || this.failure !== undefined }
  }
}

const gameLine = (line: string) => process.stderr.write(`game: ${line}\n`)

/** Plays `stream` to the first frame of op `last` and keeps the moments of the ops in `keep`. */
export async function playMoments(
  factory: ModuleFactory,
  stream: Uint8Array,
  { keep, last }: { readonly keep: ReadonlySet<number>; readonly last: number },
  layouts: Layouts,
): Promise<Played> {
  const from = performance.now()
  const watch = new OpWatch(last)
  const [moments, msAt] = [new Map<number, Moment>(), new Map<number, number>()]
  const sound = new SoundLog()
  const crying = new Set<number>()
  const game: GameModule = await factory({
    irvAudio: (samples, count) => {
      sound.add(new Float32Array(game.HEAPU8.buffer, game.HEAPU8.byteOffset + samples, count))
    },
    irvFrame: (pixels) => {
      const progress = readProgress(game.HEAPU8, game._IrvWasm_Progress(), layouts.progress)
      const { starts, ended } = watch.step(progress)
      sound.frame(watch.frame, game.HEAPU8)
      const sounds = soundsPlaying(game.HEAPU8)
      if (sounds.cries > 0) crying.add(watch.frame)
      for (const op of starts.filter((one) => keep.has(one))) {
        const start = pixels >> 1
        msAt.set(op, performance.now() - from)
        moments.set(op, {
          frame: watch.frame,
          words: game.HEAPU16.slice(start, start + FRAME_WIDTH * FRAME_HEIGHT),
          parties: readParties(game, layouts.reads),
          sounds,
        })
      }
      if (watch.frame % FRAME_LINE_EVERY === 0) {
        process.stderr.write(`${frameLine(watch.frame, progress.done)}\n`)
      }
      if (ended) throw new Stop()
    },
    print: gameLine,
    printErr: gameLine,
  })
  const readyMs = performance.now() - from
  writeStream(game, stream)
  writeKeyInput(game.HEAPU16, 0)
  try {
    game._AgbMain()
  } catch (error) {
    if (!(error instanceof Stop)) throw new ModuleTrap(watch.frame, error)
  }
  if (watch.failure !== undefined) throw watch.failure
  return { moments, msAt, readyMs, sound, crying }
}
