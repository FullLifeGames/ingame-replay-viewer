// A model of the WebAssembly page in a window of the browser test, for the specs of the pace gate
// (#201): the real tick clock, a game worker that plays the frames it is granted, and a machine that
// keeps the worker from a core at times. It gives what the browser test reads: the log of the asks
// and the kernel's account of the worker. Each fault the specs look for is a setting here.
import { TickClock } from '../src/web/wasm/clock.ts'
import { GBA_FRAMES_PER_SECOND } from '../src/web/wasm/protocol.ts'
import type { Ask } from './web-asks.ts'
import type { Account } from './web-sched.ts'

export interface ModelSettings {
  readonly speed: '1x' | '2x'
  /** The page's time to its clock, as `performance.now` runs: 0.9 of it for a clock 10 % slow. */
  readonly clockRate: number
  /** Frames the page tells its clock the game is further behind: 24 at 1x leave a lead of 0.1 s. */
  readonly hiddenLead: number
  /** What the page grants in place of the clock's answer. */
  readonly regrant: (answer: number, last: Ask, frame: number) => number
  /** The milliseconds to the next ask from the one at `now`. */
  readonly gap: (now: number) => number
  /** The milliseconds a frame takes the worker on a core. */
  readonly cost: number
  /** The milliseconds the worker sleeps after each frame by its own fault. */
  readonly nap: number
  /** Whether the machine keeps the worker from a core at `now`. */
  readonly held: (now: number) => boolean
}

/** A page and a game with no fault on a machine of their own. */
const SOUND: ModelSettings = {
  speed: '1x',
  clockRate: 1,
  hiddenLead: 0,
  regrant: (answer) => answer,
  gap: () => 1000 / 60,
  cost: 4,
  nap: 0,
  held: () => false,
}

const STEP_MS = 0.25
/** The browser test measures from 2 s after a start or a switch, over 5 s. */
const WINDOW = { from: 2000, to: 7000 }

/** The machine keeps the worker from a core for `share` of the time, `period` ms at a turn. */
export const heldFor =
  (share: number, period = 20) =>
  (now: number): boolean =>
    now % period < share * period

/** A game worker: it plays a frame while its grant allows the one it handed over, else it sleeps. */
class Worker {
  frame = 0
  readonly spent = { onCore: 0, wait: 0 }
  private done = 0
  private asleep = 0
  private readonly settings: ModelSettings

  constructor(settings: ModelSettings) {
    this.settings = settings
  }

  step(now: number, granted: number): void {
    const { cost, nap, held } = this.settings
    if (this.asleep > 0) {
      this.asleep -= STEP_MS
      return
    }
    if (granted < this.frame) return
    if (held(now)) {
      this.spent.wait += STEP_MS
      return
    }
    this.spent.onCore += STEP_MS
    this.done += STEP_MS
    if (this.done < cost) return
    this.done -= cost
    this.frame += 1
    this.asleep = nap
  }
}

/** The window's log, its account and the old gate's pace: frames over wall time, with no ask. */
export interface Modelled {
  readonly asks: Ask[]
  readonly account: Account
  readonly window: number
  readonly factor: number
  readonly ratio: number
}

/** The asks of 7 s from a start, and what the worker had spent at the window's start. */
function play(settings: ModelSettings, worker: Worker) {
  const clock = new TickClock(settings.speed, 0)
  const asks: Ask[] = [{ at: 0, granted: 0, frame: 0 }]
  let before = { ...worker.spent, frame: 0 }
  let next = settings.gap(0)
  for (let now = 0; now < WINDOW.to; now += STEP_MS) {
    const last = asks.at(-1) as Ask
    if (now === WINDOW.from) before = { ...worker.spent, frame: worker.frame }
    worker.step(now, last.granted)
    if (now < next) continue
    const { frame } = worker
    const answer = clock.allowed(now * settings.clockRate, frame - settings.hiddenLead) ?? 0
    asks.push({ at: now, granted: settings.regrant(answer, last, frame), frame })
    next = now + settings.gap(now)
  }
  return { asks, before }
}

/** Plays 7 s from a start with the faults and the load of `changes`, and returns the last five. */
export function modelWindow(changes: Partial<ModelSettings> = {}): Modelled {
  const settings = { ...SOUND, ...changes }
  const worker = new Worker(settings)
  const { asks, before } = play(settings, worker)
  const length = WINDOW.to - WINDOW.from
  const factor = settings.speed === '2x' ? 2 : 1
  const first = asks.findLastIndex((ask) => ask.at <= WINDOW.from)
  const onCore = worker.spent.onCore - before.onCore
  const wait = worker.spent.wait - before.wait
  return {
    asks: asks.slice(first),
    account: { thread: 'DedicatedWorker', window: length, onCore, wait },
    window: WINDOW.to - (asks[first]?.at ?? 0),
    factor,
    ratio: ((worker.frame - before.frame) * 1000) / length / GBA_FRAMES_PER_SECOND / factor,
  }
}

/**
 * The asks of a window of `seconds` at 60 a second, whose game stands `behind(share)` frames behind
 * the last grant when `share` of the window has passed.
 */
export function clockWindow(
  behind: (share: number) => number,
  { speed, clockRate, seconds }: { speed: '1x' | '2x'; clockRate: number; seconds: number },
): { asks: Ask[]; window: number; factor: number } {
  const clock = new TickClock(speed, 0)
  const asks: Ask[] = [{ at: 0, granted: 0, frame: 0 }]
  const count = seconds * 60
  for (let index = 1; index <= count; index += 1) {
    const at = (index * 1000) / 60
    const frame = (asks.at(-1) as Ask).granted - behind(index / count)
    asks.push({ at, granted: clock.allowed(at * clockRate, frame) ?? 0, frame })
  }
  return { asks, window: seconds * 1000, factor: speed === '2x' ? 2 : 1 }
}
