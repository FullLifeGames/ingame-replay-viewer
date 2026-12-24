// What live play on the Gen 5 page takes from the page (live-player.ts), and the two lines that it
// words by where the page stands.
import type { Gen5Hook, RunReport } from '../../gen5/hook.ts'
import type { ReadRam } from '../../gen5/ram-check.ts'
import type { LiveChoice } from '../../live/choice.ts'
import type { NotShownList } from '../not-shown-parts.ts'
import type { Words } from '../live/room-words.ts'
import type { LoadDeps } from './live-load.ts'
import { LATE_LINE, LIVE_PLAYING } from './live-words.ts'

export interface LiveDeps extends LoadDeps {
  hook: Pick<Gen5Hook, 'queueRun' | 'runReport'> & {
    onRunEnd: (listener: (report: RunReport) => void) => void
    /** Hears each `until` step of the run in hand as it begins: the pick's wait among them. */
    onUntil: (listener: (report: RunReport) => void) => void
  }
  read: ReadRam
  /** Writes the line directly above the game; '' takes it off. */
  above: (line: string) => void
  /** Writes the list of what Black 2 leaves out beside the game, which grows (#241). */
  notShown: (list: NotShownList) => void
  /** Pauses the game, or keeps one that has not started paused. */
  halt: () => void
  /** Each choice as the page hands it out, for the add-on. */
  chose?: (choice: LiveChoice) => void
  /** The words of a line that the game's text box prints, in Showdown's battle room (#247). */
  words?: Words
}

/** The status line while a round plays: the late line while the round prints it (D7). */
export const playingLine = (print: string | undefined) =>
  print === LATE_LINE ? LATE_LINE : LIVE_PLAYING

/** The line `print` as the text box says it where the page stands. */
export const boxed = (print: string | undefined, words: Words | undefined) =>
  print === undefined || words === undefined ? print : words(print)
