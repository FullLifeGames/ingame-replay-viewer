// What a window of the page's asks says (#201). On each animation frame the WebAssembly page asks
// its tick clock how many frames the game may have played, and grants them. The browser test logs
// each ask with the animation frame's time, the grant and the game's frame that the page read for
// it (e2e/asks.ts). This module adds the log up against the game's rate, and scripts/web-pace.ts
// judges the sums. Between two asks the page grants the frames owed since the first. It lets frames
// go only for a game that is further behind its last grant than LEAD_SECONDS of play, and then
// exactly the frames past it. The sums work out that number for every ask from the log alone, so no
// ask is left out: a page that grants too few frames while the game is far behind is short of them
// here, and one that grants too many is over.
import { GBA_FRAMES_PER_SECOND } from '../src/web/wasm/protocol.ts'

/** One ask of the page: its animation frame's time, its grant and the game's frame it read. */
export interface Ask {
  /** The animation frame's time in milliseconds. */
  readonly at: number
  /** The frames the game may have played after this ask. */
  readonly granted: number
  /** The frame the game had reached when the page asked. */
  readonly frame: number
}

/**
 * How far the game may fall behind its grant before the page may let frames go, in seconds of play.
 * The tick clock has the same half second (LEAD_SECONDS in src/web/wasm/clock.ts). This one is the
 * test's own on purpose and must not become an import of the clock's: the test judges the clock, and
 * a clock with a wrong lead would excuse itself. A change of the rule there is a change here too.
 */
const LEAD_SECONDS = 0.5

/** A window of asks in sums: frames where nothing else is said. */
export interface AskSums {
  /** The milliseconds from the first ask to the last. */
  readonly span: number
  /** The frames that the span pays for at the window's speed. */
  readonly owed: number
  readonly granted: number
  /** The frames the page had to let go, since the game was further behind than the lead. */
  readonly letGo: number
  readonly played: number
  /** The most frames the game was behind its last grant at an ask. */
  readonly behind: number
  /** The most frames it was past it; a game that waits for its grant holds the next one ready. */
  readonly ahead: number
  /** The milliseconds before an ask that found the game done with its last grant. */
  readonly caughtUp: number
  /** The longest time between two asks, in milliseconds. */
  readonly longestGap: number
}

const NOTHING: AskSums = {
  span: 0,
  owed: 0,
  granted: 0,
  letGo: 0,
  played: 0,
  behind: 0,
  ahead: 0,
  caughtUp: 0,
  longestGap: 0,
}

/** The sums of `asks`, in their order, at `factor` times the game's own speed. */
export function sumAsks(asks: readonly Ask[], factor: number): AskSums {
  const rate = GBA_FRAMES_PER_SECOND * factor
  const lead = Math.ceil(rate * LEAD_SECONDS)
  const step = (sums: AskSums, ask: Ask, index: number): AskSums => {
    const last = asks[index] ?? ask
    const gap = ask.at - last.at
    const owed = (gap * rate) / 1000
    const behind = last.granted - ask.frame
    return {
      span: sums.span + gap,
      owed: sums.owed + owed,
      granted: sums.granted + ask.granted - last.granted,
      // No more than this ask owes: a grant never falls, so the rest goes at the asks after it.
      letGo: sums.letGo + Math.min(owed, Math.max(0, behind - lead)),
      played: sums.played + ask.frame - last.frame,
      behind: Math.max(sums.behind, behind),
      ahead: Math.max(sums.ahead, -behind),
      caughtUp: sums.caughtUp + (behind <= 0 ? gap : 0),
      longestGap: Math.max(sums.longestGap, gap),
    }
  }
  return asks.slice(1).reduce(step, NOTHING)
}
