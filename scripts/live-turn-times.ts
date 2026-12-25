// How long a turn takes at 1x in the runs through the add-on (#251): the time from the first menu of
// a turn to the first menu of the next, which holds the player's keys, the foe's answer and the
// game's playback. A turn without a menu of its own gives no time.

export class TurnTimes {
  private turn = 0
  private since = 0
  private readonly seconds: number[] = []

  /** A menu opened in `turn` at `ms`. */
  menu(turn: number, ms: number): void {
    if (turn === this.turn) return
    if (this.turn > 0 && turn === this.turn + 1) this.seconds.push((ms - this.since) / 1000)
    this.turn = turn
    this.since = ms
  }

  /** The median and the longest turn so far; none before the second turn's menu. */
  line(): string | undefined {
    const sorted = this.seconds.toSorted((a, b) => a - b)
    const longest = sorted.at(-1)
    if (longest === undefined) return undefined
    const middle = (sorted.length - 1) / 2
    const median = ((sorted[Math.floor(middle)] ?? 0) + (sorted[Math.ceil(middle)] ?? 0)) / 2
    return (
      `seconds a turn, menu to menu: median ${median.toFixed(1)}, ` +
      `longest ${longest.toFixed(1)}, over ${String(sorted.length)}`
    )
  }
}
