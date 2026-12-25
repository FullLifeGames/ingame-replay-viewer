// The wait between two frames of a game on the page's own thread (#248). The worker blocks there
// (protocol.ts, waitForTick); here the game waits on a promise, and the browser gets its turn: it
// draws, takes keys and messages, and may pause or stop the run. DOM-free.
import { isGranted, isUnlimited, nextGrant, wakeGame } from './protocol.ts'

/**
 * How long the game plays on without a turn for the browser while nothing limits it, in
 * milliseconds. A frame took 3 to 4 ms on the build machine, so a turn holds about three and the
 * page still draws at its rate.
 */
export const TURN_BUDGET_MS = 10

/** Thrown into the game to end AgbMain once the page stopped the run. */
export class RunStopped extends Error {
  override name = 'RunStopped'

  constructor() {
    super('the page stopped the run')
  }
}

/** What the pace takes from the browser. */
export interface PageTurns {
  /** Resolves after the browser had its turn. */
  readonly turn: () => Promise<void>
  /** The time in milliseconds. */
  readonly now: () => number
}

export class PagePace {
  private readonly control: Int32Array
  private readonly turns: PageTurns
  private turnEnds = -Infinity
  private stopped = false

  constructor(control: Int32Array, turns: PageTurns) {
    this.control = control
    this.turns = turns
  }

  /**
   * Resolves once the page allows frame `frame`, after a turn of the browser; a frame out of sight,
   * undefined, needs no grant. Without a limit several frames share one turn. Throws RunStopped
   * after a stop.
   */
  async wait(frame: number | undefined): Promise<void> {
    this.checkStop()
    const unlimited = frame === undefined || isUnlimited(this.control)
    if (unlimited && this.turns.now() < this.turnEnds) return
    do {
      while (!this.allows(frame)) {
        await nextGrant(this.control)
        this.checkStop()
      }
      await this.turns.turn()
      this.checkStop()
      // A pause during the turn takes the grant back.
    } while (!this.allows(frame))
    this.turnEnds = this.turns.now() + TURN_BUDGET_MS
  }

  /** Ends the run: the wait in hand, or the next one, throws RunStopped. */
  stop(): void {
    this.stopped = true
    wakeGame(this.control)
  }

  /** Whether the page stopped the run. */
  get over(): boolean {
    return this.stopped
  }

  private allows(frame: number | undefined): boolean {
    return frame === undefined || isGranted(this.control, frame)
  }

  private checkStop(): void {
    if (this.stopped) throw new RunStopped()
  }
}

/** The browser's turns through a message channel: unlike a timer, it has no least delay. */
export function browserTurns(): PageTurns & { readonly close: () => void } {
  const { port1, port2 } = new MessageChannel()
  let next: (() => void) | undefined
  port1.onmessage = () => {
    next?.()
  }
  return {
    turn: () =>
      new Promise((resolve) => {
        next = resolve
        port2.postMessage(undefined)
      }),
    now: () => performance.now(),
    /** Ends the turn in hand and lets the channel go. */
    close: () => {
      next?.()
      port1.close()
    },
  }
}
