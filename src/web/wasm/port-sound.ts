// The sound of a game on the page's own thread (#248). That thread and the audio thread share no
// memory there, so the ring (ring.ts) lives in the worklet: the page sends each frame's samples
// over the processor's port (PortSound), and the processor sends its counts back about once a
// second and at the stop. The worker's way keeps its shared ring, and the same processor plays
// both (ringProcessor). DOM-free.
import { AUDIO_STOP, type AudioProcessorOptions, RingReader } from './audio.ts'
import { AudioRing, ringBytes } from './ring.ts'

/** The newest samples a run's meter measures: about a tenth of a second. */
export const MEASURED_SAMPLES = 8192

/** What the page hands a processor that keeps a ring of its own, of `capacity` samples. */
export interface PortedOptions extends Omit<AudioProcessorOptions, 'ring'> {
  readonly capacity: number
}

/** What only the ring's side knows, as the processor sends it. */
export interface RingReport {
  readonly skipped: number
  readonly underruns: number
  readonly overruns: number
  readonly read: number
  readonly waiting: number
}

/** What a page reads of a run's ring: the shared ring itself, or PortSound for the worklet's. */
export type RingCounts = Pick<
  AudioRing,
  'totalWritten' | 'totalRead' | 'overruns' | 'skipped' | 'underruns' | 'waiting' | 'recent'
>

/** The audio worklet's processor without the worklet. */
export interface SoundProcessor {
  /** A message on its port: a frame's samples, or AUDIO_STOP. */
  receive(message: unknown): void
  /** Plays into the outputs; false lets the audio thread drop the processor. */
  process(outputs: Float32Array[][]): boolean
}

/** Plays a ring it keeps itself, which the page fills by message, and posts its counts. */
function portedProcessor(
  { capacity, ...options }: PortedOptions,
  outputRate: number,
  post: (report: RingReport) => void,
): SoundProcessor {
  const buffer = new ArrayBuffer(ringBytes(capacity))
  const ring = new AudioRing(buffer)
  const reader = new RingReader({ ...options, ring: buffer }, outputRate)
  let unreported = 0
  let stopped = false
  const report = () => {
    const { skipped, underruns, overruns, totalRead: read, waiting } = ring
    post({ skipped, underruns, overruns, read, waiting })
  }
  return {
    receive: (message) => {
      if (stopped) return
      if (message !== AUDIO_STOP) {
        ring.push(message as Float32Array)
        return
      }
      stopped = true
      reader.stop()
      report()
    },
    process: (outputs) => {
      if (!reader.process(outputs)) return false
      unreported += outputs[0]?.[0]?.length ?? 0
      if (unreported >= outputRate) {
        unreported -= outputRate
        report()
      }
      return true
    },
  }
}

/** The processor of a run: over the ring it shares with a worker, or over one of its own. */
export function ringProcessor(
  options: AudioProcessorOptions | PortedOptions,
  outputRate: number,
  post: (report: RingReport) => void,
): SoundProcessor {
  if (!('ring' in options)) return portedProcessor(options, outputRate, post)
  const reader = new RingReader(options, outputRate)
  return {
    receive: (message) => {
      if (message === AUDIO_STOP) reader.stop()
    },
    process: (outputs) => reader.process(outputs),
  }
}

/** The audio node as PortSound sees it. */
export interface SoundNode {
  readonly port: {
    onmessage: ((event: MessageEvent<unknown>) => void) | null
    postMessage(message: unknown, transfer: ArrayBuffer[]): void
  }
  readonly context: { readonly state: string }
}

/**
 * The page's side of the ring in the worklet. It counts the samples written and keeps the newest
 * for the meter itself; the other counts are the processor's last report.
 */
export class PortSound implements RingCounts {
  private readonly node: SoundNode | undefined
  private readonly newest = new Float32Array(MEASURED_SAMPLES)
  private written = 0
  private report: RingReport = { skipped: 0, underruns: 0, overruns: 0, read: 0, waiting: 0 }

  /** `node` is undefined for a run without sound. */
  constructor(node: SoundNode | undefined) {
    this.node = node
    if (node === undefined) return
    node.port.onmessage = ({ data }) => {
      this.report = data as RingReport
    }
  }

  /**
   * Sends a copy of the samples, which lie in the module's memory. While the browser holds the
   * context suspended, nothing goes: the processor would play it late, and the messages could wait
   * without end.
   */
  push(samples: Float32Array): void {
    for (const sample of samples) this.newest[this.written++ % MEASURED_SAMPLES] = sample
    if (samples.length === 0 || this.node?.context.state !== 'running') return
    const copy = samples.slice()
    this.node.port.postMessage(copy, [copy.buffer])
  }

  get totalWritten(): number {
    return this.written >>> 0
  }

  get totalRead(): number {
    return this.report.read
  }

  get overruns(): number {
    return this.report.overruns
  }

  get skipped(): number {
    return this.report.skipped
  }

  get underruns(): number {
    return this.report.underruns
  }

  get waiting(): number {
    return this.report.waiting
  }

  /** Copies the newest samples written into the end of `out`; returns how many. */
  recent(out: Float32Array): number {
    const count = Math.min(out.length, this.written, MEASURED_SAMPLES)
    for (let i = 1; i <= count; i++) {
      out[out.length - i] = this.newest[(this.written - i) % MEASURED_SAMPLES] ?? 0
    }
    return count
  }
}
