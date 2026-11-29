// The watch on one stream's process of wasm:run (#130, D14). Inside a frame nothing can stop the
// module, since _AgbMain holds the child's one thread, and a stall on one op already ends a run
// inside the child (STALL_FRAMES, wasm-run-watch.ts). So the parent tells a hang by the child's
// progress: the child prints a frame line every FRAME_LINE_EVERY frames, and a child that prints
// none for SILENCE_SECONDS is ended. timeout's ceiling stays behind it, for a child that prints and
// never ends. A parent that exits or gets SIGINT or SIGTERM takes its child along.
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'

/** No frame line for this long, the module's load included, is a hang. */
export const SILENCE_SECONDS = 180
/** The most one stream's process may take, frame lines or not: timeout's limit. */
export const CEILING_SECONDS = 7200
/** timeout's --kill-after: SIGKILL this long after its SIGTERM, ours or its own. */
export const KILL_AFTER_SECONDS = 10
/** The child prints its frame line on every frame that is a multiple of this. */
export const FRAME_LINE_EVERY = 3000

const SECOND_MS = 1000
const FRAME_LINE = /^wasm:run: frame (\d+), op \d+$/

/** The child's progress line, which the parent's watch reads. */
export function frameLine(frame: number, op: number): string {
  return `wasm:run: frame ${String(frame)}, op ${String(op)}`
}

/** Why the ceiling ended a stream that kept printing. */
export function ceilingMessage(name: string, seconds = CEILING_SECONDS): string {
  return `${name}: no end after ${String(seconds)} s, the ceiling for one stream`
}

/** The time since the child's last frame line, from its start; pure, the clock comes in. */
export class ProgressWatch {
  /** The frame of the last frame line, 0 before the first. */
  frame = 0
  private last: number
  private readonly silenceSeconds: number

  // Plain fields: node runs this file for --play with its types stripped, which refuses a
  // parameter property.
  constructor(startMs: number, silenceSeconds = SILENCE_SECONDS) {
    this.last = startMs
    this.silenceSeconds = silenceSeconds
  }

  /** A line of the child's stderr; a frame line resets the clock. */
  note(line: string, nowMs: number): void {
    const match = FRAME_LINE.exec(line)
    if (match === null) return
    this.frame = Number(match[1])
    this.last = nowMs
  }

  /** Milliseconds left before the silence is a hang, 0 once it is. */
  remaining(nowMs: number): number {
    return Math.max(0, this.last + this.silenceSeconds * SECOND_MS - nowMs)
  }

  expired(nowMs: number): boolean {
    return this.remaining(nowMs) === 0
  }

  message(name: string): string {
    const silence = String(this.silenceSeconds)
    return `${name}: no frame for ${silence} s after frame ${String(this.frame)}, a hang inside the module`
  }
}

export interface ChildEnd {
  stdout: string
  /** The exit code, or null when a signal ended the process. */
  code: number | null
}

/** The parent's ends that take the child along. */
const PARENT_SIGNALS = ['SIGINT', 'SIGTERM'] as const
type ParentEnd = 'exit' | (typeof PARENT_SIGNALS)[number]

/** The process that runs the watch, as far as its end goes; the specs pass one of their own. */
export interface Parent {
  on: (end: ParentEnd, listener: () => void) => void
  off: (end: ParentEnd, listener: () => void) => void
  /** Sends `signal` to the parent again once the watch's listener is gone. */
  resend: (signal: (typeof PARENT_SIGNALS)[number]) => void
}

const THIS_PROCESS: Parent = {
  on: (end, listener) => process.on(end, listener),
  off: (end, listener) => process.off(end, listener),
  resend: (signal) => process.kill(process.pid, signal),
}

export interface WatchedRun {
  /** The stream, for the message. */
  name: string
  /** The limit of silence; the specs pass a short one. */
  silenceSeconds?: number | undefined
  /** The process whose end ends the child, this one unless a spec passes its own. */
  parent?: Parent | undefined
}

/**
 * Sends the child SIGTERM when the parent exits or gets a signal, and the signal on to the parent
 * once the listeners are gone, so it ends as it would without them. Returns the end it saw, if any.
 */
function endWithParent(child: ChildProcess, parent: Parent) {
  let seen: ParentEnd | undefined
  const listeners = (['exit', ...PARENT_SIGNALS] as const).map((end) => {
    const listener = (): void => {
      seen = end
      child.kill('SIGTERM')
      if (end === 'exit') return
      stop()
      parent.resend(end)
    }
    parent.on(end, listener)
    return { end, listener }
  })
  const stop = (): void => {
    for (const { end, listener } of listeners) parent.off(end, listener)
  }
  return { stop, seen: () => seen }
}

interface Silence {
  stop: () => void
  ended: () => boolean
}

/** Sends the child SIGTERM once the watch expires; timeout's --kill-after sends SIGKILL later. */
function endOnSilence(child: ChildProcess, watch: ProgressWatch): Silence {
  let ended = false
  let timer: NodeJS.Timeout | undefined
  const check = (): void => {
    if (!watch.expired(performance.now())) {
      timer = setTimeout(check, watch.remaining(performance.now()))
      return
    }
    ended = true
    child.kill('SIGTERM')
  }
  check()
  const stop = (): void => {
    clearTimeout(timer)
  }
  return { stop, ended: () => ended }
}

/**
 * Runs one stream's process, its stderr passed on line for line and read by the watch. Resolves
 * with its stdout and exit code; rejects with the watch's message when the silence ended it.
 */
export function runWatched(command: readonly string[], run: WatchedRun): Promise<ChildEnd> {
  const [file, ...args] = command
  const child = spawn(file as string, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  const watch = new ProgressWatch(performance.now(), run.silenceSeconds)
  let stdout = ''
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk))
  createInterface({ input: child.stderr }).on('line', (line) => {
    process.stderr.write(`${line}\n`)
    watch.note(line, performance.now())
  })
  const silence = endOnSilence(child, watch)
  const parent = endWithParent(child, run.parent ?? THIS_PROCESS)
  const stop = (): void => {
    silence.stop()
    parent.stop()
  }
  return new Promise((resolve, reject) => {
    child.on('error', (error) => {
      stop()
      reject(error)
    })
    child.on('close', (code) => {
      stop()
      const seen = parent.seen()
      if (seen !== undefined) reject(new Error(`${run.name}: ended with its parent on ${seen}`))
      else if (silence.ended()) reject(new Error(watch.message(run.name)))
      else resolve({ stdout, code })
    })
  })
}
