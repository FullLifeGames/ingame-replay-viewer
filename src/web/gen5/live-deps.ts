// What live play on the Gen 5 page takes from the page (live-player.ts), and the line that it words
// by where the page stands.
import type { Gen5Hook, RunReport } from '../../gen5/hook.ts'
import type { ReadRam } from '../../gen5/ram-check.ts'
import type { LiveChoice } from '../../live/choice.ts'
import type { FirstKept } from '../live/first-kept.ts'
import type { NotShownList } from '../not-shown-parts.ts'
import type { Words } from '../live/room-words.ts'
import type { Cover } from './cover.ts'
import type { LoadDeps } from './live-load.ts'
import type { PictureShelf } from './picture-shelf.ts'
import type { SceneryOption } from './scenery-option.ts'

export interface LiveDeps extends LoadDeps {
  hook: Pick<Gen5Hook, 'queueRun' | 'runReport'> & {
    onRunEnd: (listener: (report: RunReport) => void) => void
    /** Hears each `until` step of the run in hand as it begins: the pick's wait among them. */
    onUntil: (listener: (report: RunReport) => void) => void
    onMark: (listener: (name: string) => void) => void
  }
  /** The player's choice of the scenery, kept in the browser (#273). */
  scenery: SceneryOption
  read: ReadRam
  /** A copy of all of main RAM, in which the page finds the battle (#241). */
  mainRam: () => Uint8Array
  /** Writes the line directly above the game; '' takes it off. */
  above: (line: string) => void
  /** Writes the list of what Black 2 leaves out beside the game, which grows (#241). */
  notShown: (list: NotShownList) => void
  /** The cover over the game: over the boot, until a battle past turn 1 stands at its turn, and
   * with the game's last picture over the picture walk (#273). */
  cover: Pick<Cover, 'blank' | 'lift' | 'draw'>
  /** The core's picture now; refused before the game runs. */
  picture: () => Promise<Uint8Array>
  /** Where the pictures of the sceneries go; a page without one has no picture walk. */
  shelf?: PictureShelf | undefined
  /** The battle's first requests, kept over a reload of the tab (#260). */
  kept?: FirstKept | undefined
  /** Pauses the game, or keeps one that has not started paused. */
  halt: () => void
  /** Each choice as the page hands it out, for the add-on. */
  chose?: (choice: LiveChoice) => void
  /** The words of a line that the game's text box prints, in Showdown's battle room (#247). */
  words?: Words
  /** The player picks outside the game, among Showdown's own buttons (#257). */
  picksElsewhere?: () => boolean
}

/** The line `print` as the text box says it where the page stands. */
export const boxed = (print: string | undefined, words: Words | undefined) =>
  print === undefined || words === undefined ? print : words(print)
