// The Gen 5 page's speed (#72, #266): this device's figures, measured once at load, the core's
// frame rate over the last 5 s and the last 60 s for the page's speed line, and the meter of the
// core's loop with what the figures line says of the picture and the machine. src/gen5/pace.ts and
// src/gen5/frame-meter.ts hold the rules.
import { type Figures, graphicsKind } from '../../gen5/figures.ts'
import { frameMeter } from '../../gen5/frame-meter.ts'
import type { Calibration } from '../../gen5/hook.ts'
import { loopCount, paceLine, paceOver, type PaceSample } from '../../gen5/pace.ts'
import type { LoopMeter } from './core-runtime.ts'

const CALIBRATION_MS = 2000
const SHORT_SPAN_MS = 5000
const LONG_SPAN_MS = 60_000

export function calibrate(): Calibration {
  const loopTurns = loopCount(CALIBRATION_MS, () => performance.now())
  return { cores: navigator.hardwareConcurrency, loopTurns, loopMs: CALIBRATION_MS }
}

export function calibrationLine(figures: Calibration): string {
  const millions = (figures.loopTurns / 1e6).toFixed(1)
  const seconds = String(figures.loopMs / 1000)
  return `This device: ${String(figures.cores)} logical cores, ${millions} million loop turns in ${seconds} s on one thread.`
}

/** Samples the frame counter once a second and hands on the speed line. */
export function watchSpeed(frames: () => number, show: (line: string) => void): void {
  const samples: PaceSample[] = []
  setInterval(() => {
    const now = { ms: performance.now(), frame: frames() }
    samples.push(now)
    while (samples.length > 1 && now.ms - (samples[0]?.ms ?? now.ms) > LONG_SPAN_MS) {
      samples.shift()
    }
    const short = paceOver(samples, SHORT_SPAN_MS)
    const long = paceOver(samples, LONG_SPAN_MS)
    if (!short || !long) return
    show(
      `Speed over the last 5 s: ${paceLine(short)}. Over the last ${long.seconds.toFixed(0)} s: ${long.fps.toFixed(1)} fps.`,
    )
  }, 1000)
}

/** The renderer's name of a WebGL context made for the question and given back at once. */
function rendererName(): string | undefined {
  const gl = document.createElement('canvas').getContext('webgl')
  if (!gl) return undefined
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return typeof name === 'string' ? name : undefined
}

type Seen = Pick<
  Figures,
  'speed' | 'canvas' | 'shown' | 'window' | 'pixelRatio' | 'graphics' | 'cores'
>

/** The part of EmulatorJS's GameManager by which it stops the core's loop and lets it go on. */
interface LoopSwitch {
  toggleMainLoop(playing: number): void
}

export interface SpeedMeter {
  /** What core-runtime.ts calls in the core's loop. */
  loop: LoopMeter
  /** The cover lifts the speed cap, or gives it back. */
  open: (open: boolean) => void
  /** Hears each pause of the game that `manager` runs, which is not slowness. */
  watchPauses: (manager: LoopSwitch) => void
  /** What the figures line says of the speed, the picture and the machine. */
  seen: () => Seen
}

/** The page's meter; `frames` is the core's frame counter, undefined before the game runs. */
export function speedMeter(frames: () => number | undefined): SpeedMeter {
  const meter = frameMeter()
  const now = () => performance.now()
  const sight = () => {
    meter.sight(document.visibilityState === 'hidden', now())
  }
  document.addEventListener('visibilitychange', sight)
  sight()
  let graphics: Figures['graphics'] | undefined
  return {
    loop: {
      before: () => {
        meter.before(now())
      },
      hooked: () => {
        meter.hooked(now())
      },
      after: () => {
        meter.after(now(), frames())
      },
    },
    open: (open) => {
      meter.open(open)
    },
    watchPauses: (manager) => {
      const toggle = manager.toggleMainLoop.bind(manager)
      manager.toggleMainLoop = (playing) => {
        meter.rest()
        toggle(playing)
      }
    },
    seen: () => {
      const canvas = document.querySelector<HTMLCanvasElement>('#game canvas')
      return {
        speed: meter.read(now()),
        canvas: canvas ? { width: canvas.width, height: canvas.height } : undefined,
        shown: canvas ? { width: canvas.clientWidth, height: canvas.clientHeight } : undefined,
        window: { width: window.innerWidth, height: window.innerHeight },
        pixelRatio: window.devicePixelRatio,
        graphics: (graphics ??= graphicsKind(rendererName())),
        cores: navigator.hardwareConcurrency,
      }
    },
  }
}
