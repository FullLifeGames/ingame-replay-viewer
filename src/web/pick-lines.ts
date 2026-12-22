// What a page shows once a pick, a Load or a file settles (#32, #69): its list and its line, or
// its failure's line. DOM-free, so a Node spec covers it; replay-view.ts hands it the page's
// controls and status line.
import type { ReplaySummary } from './replay-choice'
import { pickedLine } from './status'
import { pickFailureLine, type PlayingGame, type VisitorLine } from './visitor'

/** What the flow shows on a page: the controls and the status line of replay-view.ts. */
export interface PickView {
  readonly testReplay: { selectedIndex: number }
  readonly showReplay: (summary: ReplaySummary) => void
  /** The summary the list shows: the newest pick that did not fail, which Start plays. */
  readonly shownReplay: () => ReplaySummary | undefined
  /** Notes where the select stands for the replay the page now holds. */
  readonly keepPick: () => void
  /** Puts the select back on the replay the page holds, after a pick failed. */
  readonly restorePick: () => void
  readonly status: (line: string) => void
  /** The sentence a page without a panel adds to a pick's line (#216); the viewer leaves it out. */
  readonly ratingsNote?: (summary: ReplaySummary) => string
  /**
   * Puts a pick's turn into the page's turn field (#217) and gives the line that says so, if the
   * pick has one; only the viewer has the field.
   */
  readonly turnLine?: (summary: ReplaySummary) => string | undefined
  /** A visitor line with its words under "Details" and its report link. */
  readonly visitorLine: (shown: VisitorLine) => void
}

/** The game that plays and its replay, while one plays. */
type Playing = () => PlayingGame | undefined

/** What a failed pick's line reads of a page's flow (#69, #129). */
export interface PickFlow {
  /** The game that plays; a page that tells none leaves it out. */
  readonly playing?: Playing
  /** True once the page holds a dump that Start can play; a page that tells none leaves it out. */
  readonly dumpReady?: () => boolean
}

/**
 * The pick the next Start plays, the one the list shows, once a dump is ready. Before that, Start
 * asks for the dump and plays nothing, so the line names no pick.
 */
const heldPick = (view: PickView, flow: PickFlow): string | undefined =>
  flow.dumpReady?.() === true ? view.shownReplay()?.label : undefined

export type Then = (summary: ReplaySummary) => void

/** The line that asks for Start: the turn's, for a pick with one, else the pick's. */
const askLine = (view: PickView, summary: ReplaySummary): string =>
  view.turnLine?.(summary) ?? pickedLine(summary.label, view.ratingsNote?.(summary))

/**
 * Shows the list of a pick, a Load or a file once it settles, then runs `then`. A failure becomes
 * the status line and puts the select back on the replay the page holds (#32); while no game
 * plays and a dump is ready, the line names that replay, which Start plays (#129).
 */
export function showPick(
  view: PickView,
  pending: Promise<ReplaySummary | undefined>,
  flow: PickFlow,
  then?: Then,
): Promise<void> {
  return pending
    .then((summary) => {
      if (summary === undefined) return
      view.showReplay(summary)
      then?.(summary)
      view.keepPick()
    })
    .catch((error: unknown) => {
      view.restorePick()
      view.visitorLine(pickFailureLine(error, flow.playing?.(), heldPick(view, flow)))
    })
}

/** After a pick from the select: the page asks for Start. */
export const pickedFrom =
  (view: PickView): Then =>
  (summary) => {
    view.status(askLine(view, summary))
  }

/** After a Load or a file: no test replay is picked, and the page asks for Start. */
export const loadedFrom =
  (view: PickView): Then =>
  (summary) => {
    view.testReplay.selectedIndex = -1
    view.status(askLine(view, summary))
  }
