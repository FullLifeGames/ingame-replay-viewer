// How the spike page hooks into the core (#72): Emscripten's main loop calls `Module.preMainLoop`
// before each iteration and `Module.postMainLoop` after it, and takes both at its start alone.
// EmulatorJS builds the Module itself, so the page wraps the core's factory `EJS_Runtime` as the
// core's script defines it and adds the calls (frame-hook.ts plays the frames, and speed.ts meters
// them, #266). `Date.now` follows the emulated frame, so the core's real-time clock reads the
// page's fixed clock (src/gen5/clock.ts).
import { CLOCK_START, clockMs } from '../../gen5/clock.ts'

/** What times each iteration of the core's loop. A call that throws costs the figures alone. */
export interface LoopMeter {
  before(): void
  hooked(): void
  after(): void
}

const unharmed = (call: () => void) => () => {
  try {
    call()
  } catch {
    // The game's loop goes on, and the figures line says less.
  }
}

/** Wraps the core's factory as its script assigns it, so the Module gets both calls. */
export function wrapRuntime(preMainLoop: () => boolean, meter: LoopMeter): void {
  // Made once, so an iteration allocates nothing.
  const before = unharmed(() => {
    meter.before()
  })
  const hooked = unharmed(() => {
    meter.hooked()
  })
  const postMainLoop = unharmed(() => {
    meter.after()
  })
  const timed = () => {
    before()
    const runs = preMainLoop()
    hooked()
    return runs
  }
  type Factory = (options: Record<string, unknown>) => Promise<unknown>
  let wrapped: Factory | undefined
  Object.defineProperty(window, 'EJS_Runtime', {
    configurable: true,
    get: () => wrapped,
    set: (factory: Factory) => {
      wrapped = (options) => factory(Object.assign(options, { preMainLoop: timed, postMainLoop }))
    },
  })
}

/** `Date.now` from the emulated frame: the core's real-time clock reads it (src/gen5/clock.ts). */
export function fixClock(frame: () => number): void {
  const { year, monthIndex, day, hour } = CLOCK_START
  const startMs = new Date(year, monthIndex, day, hour).getTime()
  Date.now = () => clockMs(startMs, frame())
}
