// What Emerald's live player (emerald-play.ts) takes from the page and tells it (#193): the page's
// hands, where the play stands, and a menu that opens again.
import type { LiveChoice } from '../../live/choice'
import type { NotShownRow } from '../not-shown-list'
import type { Round } from './emerald-round'
import type { Starter } from './emerald-start'
import type { FirstKept } from './first-kept'
import type { Words } from './room-words'

export interface EmeraldDeps extends Starter {
  /** Writes the page's status line. */
  readonly say: (line: string) => void
  /** Takes each choice as the player makes it, for the add-on. */
  readonly chose: (choice: LiveChoice) => void
  /** Takes what the battle does not show so far, with each part the game gets (#231). */
  readonly notShown: (rows: readonly NotShownRow[]) => void
  /** The words of where the page stands, for a line that Emerald prints; as it stands without. */
  readonly words?: Words | undefined
  /** The battle's first requests over a reload of the Showdown tab (#260). */
  readonly kept?: FirstKept | undefined
}

/** Where live play stands: before the game starts, playing a part, a menu open for the request
 * `rqid`, the END appended, or a stop with its sentence. `going` is the turn of a battle past turn 1
 * while the game goes there out of sight. */
export type EmeraldProgress =
  | { readonly phase: 'waiting' | 'playing' | 'ended'; readonly going?: number }
  | { readonly phase: 'menu'; readonly menu: number; readonly rqid: number }
  | { readonly phase: 'stopped'; readonly stopped: string }

/** A menu to open: the next one of its round, or one again after `line`, which says why. */
export interface Reopening {
  readonly line?: string | undefined
  readonly round: Round
  /** The refused request that Showdown sends anew: the menu waits while it is the open one. */
  readonly awaiting?: number | undefined
}
