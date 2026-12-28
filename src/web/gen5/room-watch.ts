// Black 2's page looks at its own game in Showdown's battle room (#247): the note in the game's
// place by the last two looks (room-note.ts), and the emulator that does not start (#266).
import type { GameInRoom } from '../live/room-page.ts'
import { roomWords } from '../live/room-words.ts'
import { isOver, type Look, roomNote } from './room-note.ts'

export interface NoStart {
  /** The emulator does not start: the page got no core for it, or broke. */
  readonly noStart: () => void
}

/** Says why the emulator does not start, on the page and to the room it may stand in. */
export function failedStart(
  say: (sentence: string) => void,
  room: () => NoStart | undefined,
): (sentence: string) => void {
  return (sentence) => {
    say(sentence)
    room()?.noStart()
  }
}

/** Whether the browser draws with WebGL at all. */
function hasWebGl(): boolean {
  const canvas = document.createElement('canvas')
  return (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) !== null
}

const audioOf = () => window.EJS_emulator?.gameManager?.Module.AL?.currentCtx?.audioCtx

/** What the page finds of the game now. */
function lookAt(failed: Look['failed'], alone: boolean): Look {
  const progress = window.gen5.live?.progress()
  return {
    alone,
    started: window.gen5.started(),
    failed,
    stopped: progress?.phase === 'stopped' ? roomWords(progress.stopped ?? '') : undefined,
    audio: audioOf()?.state,
    frame: window.gen5.frames(),
  }
}

/** The note by the last two looks at the game, and the press that a held sound waits for. */
export function watchGame(): Pick<GameInRoom, 'look' | 'wake'> & NoStart {
  let last: Look | undefined
  let failed: Look['failed']
  return {
    look: (alone) => {
      if (window.EJS_emulator?.failedToStart === true) failed ??= hasWebGl() ? 'other' : 'webgl'
      const now = lookAt(failed, alone)
      const note = roomNote(now, last)
      last = now
      return { note, over: isOver(window.gen5.live?.progress().phase, failed) }
    },
    noStart: () => {
      failed ??= 'other'
    },
    wake: () => {
      last = undefined
      void audioOf()?.resume()
    },
  }
}
