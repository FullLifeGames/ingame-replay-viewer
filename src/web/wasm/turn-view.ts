// The elements of the viewer's turn row (#217): the field, Go, Previous turn and Next turn.
// turn-field.ts holds their rules, and main.ts wires them to the presses.
import { element as pageElement } from '../replay-view'
import type { ReplaySummary } from '../replay-choice'
import { turnOfText } from '../replay-input'
import { afterTake, onPick } from './turn-field'

const PAGE = 'index.html'

const element = <T extends HTMLElement>(id: string, type: new () => T): T =>
  pageElement(PAGE, id, type)

export function findTurnRow() {
  const form = element('turn-form', HTMLFormElement)
  const field = element('turn', HTMLInputElement)
  const go = element('go', HTMLButtonElement)
  const previous = element('previous-turn', HTMLButtonElement)
  const next = element('next-turn', HTMLButtonElement)
  return {
    turnForm: form,
    previousTurn: previous,
    nextTurn: next,
    /** The field and Go rest until a replay is shown. */
    enableTurn: (): void => {
      field.disabled = false
      go.disabled = false
    },
    /** The loop calls this on each frame, so it writes only a change. */
    restSteps: (rest: boolean): void => {
      for (const step of [previous, next]) {
        if (step.disabled !== rest) step.disabled = rest
      }
    },
    /** The number the field holds now: its text, and the turn it names, if any. */
    typedTurn: (): { readonly text: string; readonly turn: number | undefined } => ({
      text: field.value,
      turn: turnOfText(field.value),
    }),
    /** Empties the field once a run began at `turn`, pressed while it held `text`. */
    takeTurn: (text: string, turn: number): void => {
      field.value = afterTake(field.value, text, turn)
    },
    /** A pick's turn in the field, and its line when its link named one (pick-lines.ts). */
    turnLine: (summary: ReplaySummary): string | undefined => {
      const picked = onPick(summary)
      field.value = picked.field
      return picked.line
    },
  }
}
