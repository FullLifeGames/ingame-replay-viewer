// Why a page that comes to a running battle late cannot follow it from its first request (#260). It
// never guesses: what the log and the requests leave open ends here, by name.

/** What stays open: who came in because of an own disguise or of two alike, a forme with other stats,
 * an item that came or went with no line, moves copied from the foe, or an order that the log and the
 * request disagree on. */
export type FirstUnknown = 'disguise' | 'alike' | 'forme' | 'item' | 'copied' | 'order'

/** The battle's start stays unknown because of the member `who`, by its species. */
export class FirstUnknownError extends Error {
  readonly why: FirstUnknown
  readonly who: string

  constructor(why: FirstUnknown, who: string) {
    super(`the battle's start stays unknown (${why}: ${who})`)
    this.name = 'FirstUnknownError'
    this.why = why
    this.who = who
  }
}
