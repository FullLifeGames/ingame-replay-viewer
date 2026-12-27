// Why a page that comes to a running battle late cannot follow it from its first request (#260). It
// never guesses: what the log and the requests leave open ends here, by name.

/** What stays open: who came in because of an own disguise or of two alike, a forme with other stats,
 * an item that came or went with no line, moves copied from the foe, a name that no member has
 * (`order`), or the order of the party as a whole. */
export type FirstUnknown = 'disguise' | 'alike' | 'forme' | 'item' | 'copied' | 'order' | 'party'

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
