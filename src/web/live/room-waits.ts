// What the room's page tells the add-on about turn 1 (room-port.ts): `waiting` while the player has
// nothing to do or read in it, from the port's arrival on, and `show` once it has: the prompt for
// the game file, a sentence, or the started game, which in a battle past turn 1 has to reach its turn
// first (#260). The add-on may then clear Showdown's lead buttons
// (../addon/room-view.ts), and covers them for nothing else. The live pages write their line for
// the Showdown tab into #link, where a sentence is one to read, but for the one that names the
// page's own reading.
import { SAID } from '../practice/live-said.ts'
import { sayWord } from './room-port.ts'
import { roomWords } from './room-words.ts'
import type { Port } from '../addon/port-store.ts'
import type { Note } from './room-note.ts'

/** The line while the page reads the battle it just asked for: its own work, with nothing for the
 * player to read, so the word stays `waiting` (#270). */
const READING = roomWords(SAID.noBattle)

function spoken(): boolean {
  const line = (document.getElementById('link')?.textContent ?? '').trim()
  return line !== '' && line !== READING
}

/** What a look at the game found. */
interface Looked {
  readonly note: Note | undefined
  readonly over: boolean
}

export function waitWord(stands: () => boolean) {
  let port: Pick<Port, 'postMessage'> | undefined
  /** The page asks the player for the game file. */
  let asking = false
  let found: Looked = { note: undefined, over: false }
  let said: boolean | undefined
  const tell = () => {
    // The game names its own work, such as a build or the turn it goes to, while the player has
    // nothing to do.
    const reads = found.note !== undefined && !['busy', 'going'].includes(found.note.kind)
    const waits = !asking && !stands() && !reads && !found.over && !spoken()
    if (port === undefined || waits === said) return
    said = waits
    sayWord(port, waits ? 'waiting' : 'show')
  }
  return {
    /** The prompt for the game file stands, or the file it took is refused. */
    asks: () => {
      asking = true
      tell()
    },
    /** The game has its file. The next look says what the page does with it. */
    file: () => {
      asking = false
    },
    /** The port is there: the words go from now on. */
    connect: (to: Pick<Port, 'postMessage'>) => {
      port = to
      tell()
    },
    /** A look at the game. */
    look: (looked: Looked) => {
      found = looked
      tell()
    },
  }
}
