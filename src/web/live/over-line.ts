// The result line of the Showdown tab (#194). The log holds the result as soon as the last move
// went out, and Emerald plays that turn for another half minute or more. The line waits until the
// game is over, so the player reads the result after the last turn and not during it. No DOM.

export interface OverLine {
  /** The log holds the result `line`: it shows at once when no game plays, else it waits. */
  over(line: string): void
  /** Shows a held line once the game is over; the page calls it after each frame. */
  tick(): void
  /** Forgets a held line: a new Join my battle begins a new battle. */
  drop(): void
}

/** `show` writes the line; `playing` says whether a game still plays the battle. */
export function overLine(show: (line: string) => void, playing: () => boolean): OverLine {
  let held: string | undefined
  return {
    over: (line) => {
      if (playing()) held = line
      else show(line)
    },
    tick: () => {
      if (held === undefined || playing()) return
      const line = held
      held = undefined
      show(line)
    },
    drop: () => {
      held = undefined
    },
  }
}
