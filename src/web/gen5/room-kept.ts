// The game file in Showdown's battle room (#247): the browser keeps the picked one
// (../kept-file.ts), so the next battle starts at the press of "Play in Black 2". This module holds
// what the page does with it and what the panel under the bar's name says. The write runs beside the
// game's start, which does not wait for it. A browser that refuses storage gets no sentence, and the
// page asks each time. The live page in a tab of its own and the replay pages keep nothing.
import { checkBlack2, HEADER_SIZE } from '../../gen5/nds-header.ts'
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

/** The check of a picked file's header (main.ts, `readDump`), for a kept one. */
export async function isBlack2(file: File): Promise<boolean> {
  return checkBlack2(new Uint8Array(await file.slice(0, HEADER_SIZE).arrayBuffer())).ok
}

export function roomKept(store: KeptFile, panel: KeptPanel, game: string) {
  let found: File | undefined
  let taken: File | undefined
  return {
    /** Takes the kept file through `use`, the way of a picked one; else `ask`. */
    start: async (use: (file: File) => Promise<void>, ask: () => void): Promise<void> => {
      panel.reading(readingLine(game))
      found = await store.read()
      if (found === undefined) {
        panel.reading(undefined)
        ask()
        return
      }
      await use(found)
      if (taken === found) return
      // The page could not play it, so it asks as for the first time.
      await store.forget()
      panel.reading(undefined)
      ask()
    },
    /** The page plays with `file`: a picked one is written, the kept one is there already. */
    picked: (file: File): void => {
      taken = file
      panel.reading(undefined)
      if (file === found) {
        panel.show(keptLine(game), true)
        return
      }
      void store.write(file).then((written) => {
        if (written === 'kept') panel.show(keptLine(game), true)
        else if (written === 'failed') panel.show(notKeptLine(game), false)
      })
    },
    forget: async (): Promise<void> => {
      if (await store.forget()) panel.show(forgottenLine(game), false)
      else panel.show(NOT_FORGOTTEN, true)
    },
  }
}
