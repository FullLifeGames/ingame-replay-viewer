// How fast the game runs as the player sees it (#266): the core's loop tells the meter each pass,
// before our hook, after it, and after the core's iteration with the core's frame counter. The
// meter sums over seconds and never judges a single frame, since a browser may round its clock to a
// millisecond. It keeps one row of numbers per second in an array of its own, so a pass allocates
// nothing. Time while the page is out of sight counts apart, and time while the game is paused not
// at all. The times come in from the page.
import { DS_FRAME_RATE } from './pace.ts'

/** A pause between two frames that is longer than the sound's buffer (EmulatorJS's
 * `audio_latency`). */
export const GAP_MS = 64

const SHORT_S = 10
const LONG_S = 60
/** The seconds kept: the long span and the second in hand. */
const ROWS = LONG_S + 1
// The columns of a second's row.
const SECOND = 0
const MS = 1
const FRAMES = 2
const CORE = 3
const HOOK = 4
const PASSES = 5
const IDLE = 6
const GAPS = 7
const LONGEST = 8
const STRIDE = 9

/** The figures over the last minute, undefined where nothing is measured yet. */
export interface Measured {
  /** Frames a second over the last 10 s and the last 60 s. */
  fpsShort: number | undefined
  fpsLong: number | undefined
  /** The seconds in sight that `fpsLong` covers. */
  longSeconds: number
  /** Milliseconds a frame in the core's iteration, and in the page's hook before it. */
  coreMs: number | undefined
  hookMs: number | undefined
  /** The share of the loop's passes that ran no frame. */
  idleShare: number | undefined
  /** Pauses between two frames over GAP_MS, and the longest pause. */
  gaps: number
  longestGapMs: number | undefined
  /** A frame of the game makes a frame of sound, so what is short of the DS's rate is lost. */
  soundLost: number | undefined
  /** The rate under the first cover, which runs without the speed cap. */
  startFps: number | undefined
  hiddenSeconds: number
}

export interface FrameMeter {
  before(ms: number): void
  hooked(ms: number): void
  after(ms: number, frame: number | undefined): void
  /** The page goes out of sight or comes back. */
  sight(hidden: boolean, ms: number): void
  /** The loop stops for a pause of the game, or goes on after one. */
  rest(): void
  /** The cover lifts the speed cap, or gives it back. */
  open(open: boolean): void
  read(ms: number): Measured
}

const share = (part: number, whole: number) => (whole > 0 ? part / whole : undefined)

class Meter implements FrameMeter {
  private readonly rows = new Float64Array(ROWS * STRIDE).fill(-1)
  private beganAt = 0
  private hookedAt = 0
  private lastAt: number | undefined
  private lastFrame: number | undefined
  private frameAt: number | undefined
  private hiddenAt: number | undefined
  private hiddenMs = 0
  private start: 'ahead' | 'open' | 'done' = 'ahead'
  private startMs = 0
  private startFrames = 0

  before(ms: number): void {
    this.beganAt = ms
  }

  hooked(ms: number): void {
    this.hookedAt = ms
  }

  after(ms: number, frame: number | undefined): void {
    if (this.hiddenAt !== undefined || frame === undefined) return
    const { lastAt, lastFrame } = this
    this.lastAt = ms
    this.lastFrame = frame
    if (lastAt === undefined || lastFrame === undefined) return
    this.count(ms, ms - lastAt, Math.max(0, frame - lastFrame))
  }

  private count(ms: number, passed: number, ran: number): void {
    const at = this.row(Math.floor(ms / 1000))
    this.add(at + MS, passed)
    this.add(at + PASSES, 1)
    if (this.start === 'open') {
      this.startMs += passed
      this.startFrames += ran
    }
    if (ran === 0) {
      this.add(at + IDLE, 1)
      return
    }
    this.add(at + FRAMES, ran)
    this.add(at + CORE, ms - this.hookedAt)
    this.add(at + HOOK, this.hookedAt - this.beganAt)
    this.gap(at, ms)
  }

  private gap(at: number, ms: number): void {
    const gap = this.frameAt === undefined ? 0 : ms - this.frameAt
    this.frameAt = ms
    if (gap > GAP_MS) this.add(at + GAPS, 1)
    if (gap > (this.rows[at + LONGEST] ?? 0)) this.rows[at + LONGEST] = gap
  }

  private add(at: number, value: number): void {
    this.rows[at] = (this.rows[at] ?? 0) + value
  }

  /** Where the row of `second` begins, emptied if it held another second. */
  private row(second: number): number {
    const at = (second % ROWS) * STRIDE
    if (this.rows[at + SECOND] !== second) {
      this.rows.fill(0, at, at + STRIDE)
      this.rows[at + SECOND] = second
    }
    return at
  }

  sight(hidden: boolean, ms: number): void {
    if (hidden === (this.hiddenAt !== undefined)) return
    if (this.hiddenAt !== undefined) this.hiddenMs += ms - this.hiddenAt
    this.hiddenAt = hidden ? ms : undefined
    this.rest()
  }

  rest(): void {
    // No pass, frame or gap reaches across a pause or the time out of sight.
    this.lastAt = undefined
    this.frameAt = undefined
  }

  open(open: boolean): void {
    if (open && this.start === 'ahead') this.start = 'open'
    else if (!open && this.start === 'open') this.start = 'done'
  }

  /** One column over the last `span` seconds, added up, or its largest value. */
  private over(column: number, second: number, span: number, largest = false): number {
    let total = 0
    for (let at = 0; at < ROWS * STRIDE; at += STRIDE) {
      const then = this.rows[at + SECOND] ?? -1
      if (then < 0 || then <= second - span) continue
      const value = this.rows[at + column] ?? 0
      total = largest ? Math.max(total, value) : total + value
    }
    return total
  }

  private rate(second: number, span: number): number | undefined {
    return share(this.over(FRAMES, second, span) * 1000, this.over(MS, second, span))
  }

  read(ms: number): Measured {
    const second = Math.floor(ms / 1000)
    const long = (column: number, largest?: boolean) => this.over(column, second, LONG_S, largest)
    const frames = long(FRAMES)
    const fpsLong = this.rate(second, LONG_S)
    const hidden = this.hiddenMs + (this.hiddenAt === undefined ? 0 : ms - this.hiddenAt)
    return {
      fpsShort: this.rate(second, SHORT_S),
      fpsLong,
      longSeconds: long(MS) / 1000,
      coreMs: share(long(CORE), frames),
      hookMs: share(long(HOOK), frames),
      idleShare: share(long(IDLE), long(PASSES)),
      gaps: long(GAPS),
      longestGapMs: long(LONGEST, true) || undefined,
      soundLost: fpsLong === undefined ? undefined : Math.max(0, 1 - fpsLong / DS_FRAME_RATE),
      startFps: share(this.startFrames * 1000, this.startMs),
      hiddenSeconds: hidden / 1000,
    }
  }
}

export function frameMeter(): FrameMeter {
  return new Meter()
}
