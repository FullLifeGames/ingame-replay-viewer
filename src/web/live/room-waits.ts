// What the room's page tells the add-on about turn 1 (room-port.ts): `waiting` while the game has its
// file and has nothing for the player to do or read, and `show` once that ends. The add-on may then
// clear Showdown's lead buttons (../addon/room-view.ts). The live pages write their line for the
// Showdown tab into #link, where a sentence is one to read.
import { sayWord } from './room-port.ts'
import type { Port } from '../addon/port-store.ts'
import type { Note } from './room-note.ts'

const spoken = (): boolean => (document.getElementById('link')?.textContent ?? '').trim() !== ''

export function waitWord(started: () => boolean) {
  let port: Pick<Port, 'postMessage'> | undefined
  let file = false
  let said = false
  return {
    /** The game has its file. */
    file: () => {
      file = true
    },
    /** The port is there: the words go from now on. */
    connect: (to: Pick<Port, 'postMessage'>) => {
      port = to
    },
    /** A look at the game. */
    look: ({ note, over }: { readonly note: Note | undefined; readonly over: boolean }) => {
      const waits = file && !started() && note === undefined && !over && !spoken()
      if (port === undefined || waits === said) return
      said = waits
      sayWord(port, waits ? 'waiting' : 'show')
    },
  }
}
