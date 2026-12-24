// The two file fields of the Gen 5 page mixed up (#220): a game file in the replay field, a saved
// replay in the dump field. Each gets a sentence that names the other field, and no sentence
// prints the file's name. A game file is told apart by a zero byte at its front, which no kind of
// saved replay holds.
import { HEADER_SIZE } from '../../gen5/nds-header.ts'
import { readSavedFile } from '../../script/saved-replay.ts'
import { LARGEST_FILE, readPicked, type SavedFile } from '../replay-source.ts'

export const NOT_A_REPLAY =
  'This file holds no replay. If it is your Black 2 (USA) dump, pick it in the dump field.'

export const REPLAY_AS_DUMP =
  'This file is a replay. Pick it at "Replay file", and your Black 2 (USA) dump in the dump field.'

/** A picked or dropped file, with the read of its front that `File` gives. */
export interface PickedFile extends SavedFile {
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> }
}

/** A file in the replay field that is no text, so no saved replay of any kind. */
export class NotAReplayError extends Error {
  override name = 'NotAReplayError'
}

export async function isBinary(file: PickedFile): Promise<boolean> {
  const front = await readPicked(() => file.slice(0, HEADER_SIZE).arrayBuffer())
  return new Uint8Array(front).includes(0)
}

/** What the dump field says about a file that is no Black 2 dump: `reason`, the header check's
 * words, unless the file is a saved replay and the page is not the live one, which has no field
 * for a replay. */
export async function dumpRefusal(file: SavedFile, reason: string, live = false): Promise<string> {
  if (live || file.size > LARGEST_FILE) return reason
  try {
    readSavedFile(await file.text(), file.name).replay()
  } catch {
    return reason
  }
  return REPLAY_AS_DUMP
}
