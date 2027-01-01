// The game file in Showdown's battle room (#247): the browser keeps the picked one
// (../kept-file.ts), so the next battle starts at the press of "Play in …". This module holds
// what the page does with it and what the panel under the bar's name says. The write runs beside the
// game's start, which does not wait for it. A browser that refuses storage gets no sentence, and the
// page asks each time. The live page in a tab of its own and the replay pages keep nothing.
//
// A start from the kept file reads it late, after Team Preview and the core's load. Firefox takes
// the bytes of a deleted row away from that start, which then fails. So the panel does not offer
// "Forget the game file" until no start waits for the kept file.
//
// The game hears what becomes of its file, since Black 2 keeps pictures beside it (#273).
import type { KeptFile } from '../kept-name.ts'

export const keptLine = (game: string): string =>
  `${game} stays in this browser for the next battle.`
export const notKeptLine = (game: string): string =>
  `This browser could not keep ${game}, so the next battle asks for the file again.`
export const forgottenLine = (game: string): string =>
  `The next battle asks for your ${game} game file again.`
const readingLine = (game: string): string => `Looking for the ${game} game file this browser kept.`
const NOT_FORGOTTEN =
  'This browser did not delete the file. Clear its data for this page to delete it.'

/** The panel under the bar's name: its sentence, and whether "Forget the game file" stands there.
 * `reading` puts a sentence on the stage while the page reads the kept file, and none takes it off.
 */
export interface KeptPanel {
  reading(sentence: string | undefined): void
  show(sentence: string, forgettable: boolean): void
}

/** What the game hears: it plays with the kept file, or with a new one, or the browser deleted the
 * one it kept. */
export type FileWord = 'kept' | 'new' | 'forgotten'

export function roomKept(
  store: KeptFile,
  panel: KeptPanel,
  game: string,
  tell: (is: FileWord) => void = () => undefined,
) {
  let found: File | undefined
  let taken: File | undefined
  /** The game has started, or no start will come. */
  let done = false
  const forgotten = async (): Promise<boolean> => {
    const gone = await store.forget()
    if (gone) tell('forgotten')
    return gone
  }
  return {
    /** Takes the kept file through `use`, the way of a picked one; else `ask`. A `use` that rejects
     * said its reason on the page and has nothing against the file, which then stays. */
    start: async (use: (file: File) => Promise<void>, ask: () => void): Promise<void> => {
      panel.reading(readingLine(game))
      found = await store.read()
      if (found === undefined) {
        panel.reading(undefined)
        ask()
        return
      }
      try {
        await use(found)
      } catch {
        taken = found
        panel.reading(undefined)
        panel.show(keptLine(game), done)
      }
      if (taken === found) return
      // The page could not play it, so it asks as for the first time.
      await forgotten()
      panel.reading(undefined)
      ask()
    },
    /** The page plays with `file`: a picked one is written, the kept one is there already. */
    picked: (file: File): void => {
      taken = file
      panel.reading(undefined)
      tell(file === found ? 'kept' : 'new')
      if (file === found) {
        panel.show(keptLine(game), done)
        return
      }
      void store.write(file).then((written) => {
        if (written === 'kept') panel.show(keptLine(game), true)
        else if (written === 'failed') panel.show(notKeptLine(game), false)
      })
    },
    /** What the page sees of the game: it has started, or it is over, which
     * covers a start that failed. */
    look: (started: boolean, over: boolean): void => {
      if (done || !(started || over)) return
      done = true
      if (taken !== undefined && taken === found) panel.show(keptLine(game), true)
    },
    forget: async (): Promise<void> => {
      if (await forgotten()) panel.show(forgottenLine(game), false)
      else panel.show(NOT_FORGOTTEN, true)
    },
  }
}
