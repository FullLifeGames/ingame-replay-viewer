// The line beside the choice of a replay while it is closed (#242): the page's own words while a
// start or an opening runs, and a call to reload once the replay failed before the run could take
// another one. The element comes in as a parameter.
import { STRANDED_NOTE } from './replay-words.ts'

export function heldNote(note: Pick<HTMLElement, 'hidden' | 'textContent'> | null) {
  const written = note?.textContent ?? ''
  return {
    hold: (closed: boolean): void => {
      if (!note) return
      note.hidden = !closed
      note.textContent = written
    },
    stranded: (): void => {
      if (note) note.textContent = STRANDED_NOTE
    },
  }
}
