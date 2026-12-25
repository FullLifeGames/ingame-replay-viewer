// One run of the game on the viewer (#35): the module built from the dump, the thread it
// plays on (module-way.ts), the shared buffers, the tick clock and the sound. main.ts holds the
// page's state and starts and stops runs through this file. The e2e covers it, as it covers the page's wiring.
import { applyBps } from '../../patch/bps-apply'
import type { SlotDescription } from '../../patch/slot'
import { fetchBytes, fetchJson } from '../fetch'
import { checkBaseRom, readSlotDescription } from '../rom'
import { ROM_FILES } from '../rom-files'
import { AUDIO_PROCESSOR, AUDIO_STOP, AudioMeter, type AudioProcessorOptions } from './audio'
import { type Silence, silenceOf, type Sound } from './audio-opener'
import workletUrl from './audio-worklet.ts?worker&url'
import { TickClock } from './clock'
import { buildFailure, RunFailure, workerFailure } from './failures'
import { WASM_FILES } from './files'
import { type GameReport, loadGlue } from './game-run'
import { gameLayouts } from './layouts'
import { startMessage, type StartMessage } from './messages'
import { memoryOf, wayHere } from './module-way'
import { type GameHost, startOnPage } from './own-thread'
import type { Speakers } from './pause'
import { MEASURED_SAMPLES, type PortedOptions, PortSound, type RingCounts } from './port-sound'
import {
  createShared,
  GBA_FRAMES_PER_SECOND,
  MIXER_RATE,
  readOpening,
  readStatus,
  type Speed,
  speedAtEnd,
  writePace,
} from './protocol'
import { AudioRing } from './ring'

// About 1.56 s of the game's sound, left and right: the ring takes a power of two (ring.ts).
const AUDIO_CAPACITY = 2 ** 17
// The latency cap: at most 0.2 s of sound waits in the ring. Past it, the worklet skips the oldest
// samples down to 0.1 s, so a worker that writes faster than the audio clock plays stays in step.
const AUDIO_LATENCY = 2 * Math.round(MIXER_RATE / 5)
// The reserve (#47): two frames of sound, 1408 pairs or 33 ms, wait in the ring before the worklet
// plays, at the start and after each dry spell. It stays under half of the cap's 0.1 s floor.
const AUDIO_RESERVE = 2 * 2 * Math.round(MIXER_RATE / GBA_FRAMES_PER_SECOND)
// How the worklet plays on both ways, whoever keeps the ring.
const PLAYED = { rate: MIXER_RATE, latency: AUDIO_LATENCY, reserve: AUDIO_RESERVE }

export interface Built {
  readonly module: WebAssembly.Module
  readonly slot: SlotDescription
}

export interface Picked {
  readonly id: string
  readonly stream: Uint8Array
  /** A live battle's channel (live-channel.ts); a replay has none. */
  readonly live?: ArrayBufferLike
  /**
   * For a stream that opens at a turn (#217): the instructions of its catch-up, which play out of
   * sight (opening.ts).
   */
  readonly opening?: number | undefined
}

/** One run of the game: its thread, its shared buffers, its clock and its sound, if any. */
export interface Run {
  readonly host: GameHost
  readonly control: Int32Array
  /** The two frame buffers; the page reads them through readFrame (frame-swap.ts) only. */
  readonly frames: ArrayBufferLike
  readonly clock: TickClock
  /** The counts of the run's audio ring, wherever it lies. */
  readonly ring: RingCounts
  readonly output: AudioWorkletNode | undefined
  /** The processor's link to the speakers, which a Start during the run's pause cuts first. */
  readonly speakers: Speakers
  /** Why the run plays without sound; undefined when it has sound. */
  readonly silence: Silence | undefined
  readonly startedAt: number
  /** The pick's opening, 0 for a replay from its start. */
  readonly opening: number
  /** When the press that started the run came; the run's start where no press was noted. */
  pressedAt: number
  /** From the press to the first frame of the turn, once a jump got there. */
  openedMs: number | undefined
  finishedMs: number | undefined
  /** The samples written into the ring by the page's first look at END. */
  writtenToEnd: number | undefined
  /** The run's failure line, once it failed. */
  failure: string | undefined
}

/**
 * The module built from the dump. `checked` is called once the file passed checkBaseRom, before
 * the patch is fetched. A rejection after that call says nothing against the file; an error that
 * `checked` throws ends the build and comes out as it is.
 */
export async function buildModule(dump: Blob, checked?: () => void): Promise<Built> {
  const bytes = await checkBaseRom(dump)
  checked?.()
  const [patch, json] = await Promise.all([fetchBytes(WASM_FILES.patch), fetchJson(ROM_FILES.slot)])
  const slot = readSlotDescription(json)
  try {
    const game = applyBps(patch, bytes)
    const module = await WebAssembly.compile(game as Uint8Array<ArrayBuffer>)
    return { module, slot }
  } catch (error: unknown) {
    throw buildFailure(error)
  }
}

/** Opens the page's audio context with the worklet that plays the ring (AudioOpener's factory). */
export async function openAudioContext(): Promise<AudioContext> {
  const context = new AudioContext()
  await context.audioWorklet.addModule(workletUrl)
  return context
}

/** The run's sound: a processor that plays a ring into the context, or why there is none. */
function connectRing(sound: Sound, ring: { ring: ArrayBufferLike } | { capacity: number }) {
  if ('reason' in sound) return { output: undefined, silence: sound }
  const processorOptions: AudioProcessorOptions | PortedOptions = { ...ring, ...PLAYED }
  try {
    const node = new AudioWorkletNode(sound, AUDIO_PROCESSOR, {
      numberOfInputs: 0,
      outputChannelCount: [2],
      processorOptions,
    })
    node.connect(sound.destination)
    return { output: node, silence: undefined }
  } catch (error: unknown) {
    return { output: undefined, silence: silenceOf('the audio worklet failed', error) }
  }
}

/** The processor's link to the speakers; nothing to cut for a run without sound. */
function speakersOf(output: AudioWorkletNode | undefined): Speakers {
  let muted = false
  return {
    get muted() {
      return muted
    },
    mute: () => {
      muted = true
      output?.disconnect()
    },
    unmute: () => {
      muted = false
      output?.connect(output.context.destination)
    },
  }
}

/**
 * A worker for the run. An error event, a throw the worker did not catch, reads as the game's stop
 * (S5-11).
 */
function startInWorker(message: StartMessage): GameHost {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker.postMessage(message)
  return {
    watch: (failed) => {
      worker.onmessage = ({ data }: MessageEvent<GameReport>) => {
        if (data.type === 'failed') failed(data)
      }
      worker.onerror = (event) => {
        failed(workerFailure(event.message))
      }
    },
    stop: () => {
      worker.terminate()
    },
  }
}

/**
 * The thread of a run by the page's way, with its ring and its sound. A worker writes a ring that
 * the page shares with it; a game on the page's thread sends its samples to the processor's ring
 * (port-sound.ts), and the page allocates none. The sound is connected before the game's thread is,
 * so nothing fails between.
 */
function startGame(built: Built, picked: Picked, speed: Speed, sound: Sound) {
  // A page with no way was refused before its Start (module-way.ts).
  const way = wayHere()
  // Two samples is the smallest ring, for the page's thread, which leaves it empty.
  const buffers = createShared(way === 'worker' ? AUDIO_CAPACITY : 2, memoryOf(way))
  writePace(new Int32Array(buffers.control), speed)
  const glue = new URL(WASM_FILES.glue, document.baseURI).href
  const message = startMessage(built, picked, buffers, glue)
  if (way === 'worker') {
    const connected = connectRing(sound, { ring: buffers.audio })
    const host = startInWorker(message)
    return { ...connected, buffers, host, ring: new AudioRing(buffers.audio) }
  }
  const connected = connectRing(sound, { capacity: AUDIO_CAPACITY })
  const ring = new PortSound(connected.output)
  const host = startOnPage(message, gameLayouts(), loadGlue, ring)
  return { ...connected, buffers, host, ring }
}

/** Starts a run of the pick on the built module: its game's thread, its clock and its sound. */
export function startRun(built: Built, picked: Picked, speed: Speed, sound: Sound): Run {
  const { buffers, host, ring, output, silence } = startGame(built, picked, speed, sound)
  const now = performance.now()
  return {
    host,
    control: new Int32Array(buffers.control),
    frames: buffers.frames,
    clock: new TickClock(speed, now),
    ring,
    output,
    speakers: speakersOf(output),
    silence,
    startedAt: now,
    opening: picked.opening ?? 0,
    pressedAt: now,
    openedMs: undefined,
    finishedMs: undefined,
    writtenToEnd: undefined,
    failure: undefined,
  }
}

/** Keeps the run's failure line in it, for the test hook, and hands the failure to `show`. */
export function watchRun(run: Run, show: (failure: RunFailure) => void): void {
  run.host.watch((report) => {
    run.failure = report.line
    show(new RunFailure(report))
  })
}

/** Ends a run: its game, and its processor on the audio thread (AUDIO_STOP). */
export function stopRun(run: Run): void {
  run.host.stop()
  run.output?.port.postMessage(AUDIO_STOP)
  run.output?.disconnect()
}

/** The page's first look at END: the time and the sound so far. Returns the speed from now on. */
export function reachEnd(run: Run, now: number): Speed {
  run.finishedMs = now - run.startedAt
  run.writtenToEnd = run.ring.totalWritten
  return speedAtEnd(run.clock.speed)
}

/** The sound's numbers for the test hook: what went through the ring and how loud it was. */
function audioStatus(run: Run) {
  const { ring } = run
  const recent = new Float32Array(MEASURED_SAMPLES)
  const meter = new AudioMeter()
  meter.add(recent.subarray(recent.length - ring.recent(recent)))
  const context = run.output?.context as AudioContext | undefined
  return {
    written: ring.totalWritten,
    read: ring.totalRead,
    writtenToEnd: run.writtenToEnd,
    overruns: ring.overruns,
    skipped: ring.skipped,
    underruns: ring.underruns,
    /** The samples that wait in the ring before the worklet plays, left and right counted. */
    reserve: AUDIO_RESERVE,
    rms: meter.rms,
    rate: context?.sampleRate,
    state: context?.state,
    silence: run.silence,
  }
}

/** The test hook's view of a run (e2e/wasm-play.spec.ts). */
export function hookStatus(run: Run) {
  return {
    ...readStatus(run.control),
    speed: run.clock.speed,
    paused: run.clock.paused,
    wallMs: performance.now() - run.startedAt,
    finishedMs: run.finishedMs,
    failure: run.failure,
    /** The opening word: above 0 while a jump goes to its turn. */
    opening: readOpening(run.control),
    openedMs: run.openedMs,
    audio: audioStatus(run),
  }
}
