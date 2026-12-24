// The turn row that both games' pages have (#217, #223): what a pick puts into the field, what the
// field holds once a run took its turn, the line for a turn past the end, and the row's elements:
// the field, Go, Previous turn and Next turn. Each page wires the elements to its own runs, and
// each gives its own words for a picked link. The rules are DOM-free; the elements are found only
// when a page asks for them.
import { element as pageElement } from './page-element.ts'
import { turnOfText } from './replay-input.ts'
import { pastEndLine, pickedPastEndLine, pickedTurnLine } from './turn-lines.ts'

/** What the row reads of a picked replay. */
export interface TurnSummary {
  readonly label: string
  /** The turn of the link the replay came by, which may lie past the end. */
  readonly turn?: number
  /** The battle's last turn, 0 for one that ends before its first. */
  readonly lastTurn: number
}

/** A page's words for a pick by a link with a turn. */
export interface PickedWords {
  readonly picked: (label: string, turn: number) => string
  readonly pastEnd: (label: string, turn: number, last: number) => string
}

const PRESS_START_WORDS: PickedWords = { picked: pickedTurnLine, pastEnd: pickedPastEndLine }

/** A link's turn that the replay has; undefined without one and past the end. */
export const linkTurn = ({ turn, lastTurn }: TurnSummary): number | undefined =>
  turn !== undefined && turn <= lastTurn ? turn : undefined

/** What a settled pick puts into the field, and its line when its link named a turn. */
export function onPick(
  summary: TurnSummary,
  words: PickedWords = PRESS_START_WORDS,
): { field: string; line: string | undefined } {
  const { label, turn, lastTurn } = summary
  if (turn === undefined) return { field: '', line: undefined }
  return linkTurn(summary) === undefined
    ? { field: '', line: words.pastEnd(label, turn, lastTurn) }
    : { field: String(turn), line: words.picked(label, turn) }
}

/**
 * The field once a run began at `turn`, pressed while the field `held` this text; a number typed
 * since stays. A press on an empty field takes a link's turn, which the pick then put into it.
 */
export function afterTake(field: string, held: string, turn: number): string {
  const taken = held === '' && turn > 0 ? String(turn) : held
  return field === taken ? '' : field
}

/** The line for a turn that the replay of `summary` lacks; undefined for one it has. */
export const pastEnd = (summary: TurnSummary | undefined, turn: number): string | undefined =>
  summary !== undefined && turn > summary.lastTurn
    ? pastEndLine(summary.label, turn, summary.lastTurn)
    : undefined

/** The turn on screen, or the one a run goes to, in a replay whose last turn is `last`. */
export interface StepsAt {
  readonly turn: number
  readonly last: number
}

/** Previous turn rests at turn 0, Next turn at the last turn. */
export const stepRests = (turn: number, last: number): { previous: boolean; next: boolean } => ({
  previous: turn <= 0,
  next: turn >= last,
})

const PAGE = 'index.html'

const element = <T extends HTMLElement>(id: string, type: new () => T): T =>
  pageElement(PAGE, id, type)

/** The row's elements on the page. */
export function findTurnRow(words?: PickedWords) {
  const form = element('turn-form', HTMLFormElement)
  const field = element('turn', HTMLInputElement)
  const go = element('go', HTMLButtonElement)
  const previous = element('previous-turn', HTMLButtonElement)
  const next = element('next-turn', HTMLButtonElement)
  return {
    turnForm: form,
    turnField: field,
    previousTurn: previous,
    nextTurn: next,
    /** The field and Go rest until a replay is shown. */
    enableTurn: (on = true): void => {
      field.disabled = !on
      go.disabled = !on
    },
    /** The replay's last turn, which the browser holds the field to; undefined for no replay. */
    limitTurn: (last: number | undefined): void => {
      field.max = last === undefined ? '' : String(last)
    },
    /** The browser refuses a number past the end at the field, with its own bubble, and no press
     * of Go follows: `say` gets the line for the replay that `summary` names (#242). */
    sayPastEnd: (summary: () => TurnSummary | undefined, say: (line: string) => void): void => {
      field.addEventListener('invalid', () => {
        const turn = turnOfText(field.value)
        const line = turn === undefined ? undefined : pastEnd(summary(), turn)
        if (line !== undefined) say(line)
      })
    },
    /** Both steps rest with `rest`, and each at its end of the replay. A step that comes to rest
     * at an end while it holds the focus gives it to the field: the browser would drop it to the
     * page, where Space pauses. The loop calls this on each frame, so it writes only a change. */
    restSteps: (rest: boolean, at?: StepsAt): void => {
      const ends = at && stepRests(at.turn, at.last)
      const atEnd = [ends?.previous === true, ends?.next === true]
      for (const [index, step] of [previous, next].entries()) {
        const rests = rest || atEnd[index] === true
        if (step.disabled === rests) continue
        if (atEnd[index] === true && document.activeElement === step) field.focus()
        step.disabled = rests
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
    turnLine: (summary: TurnSummary): string | undefined => {
      const picked = onPick(summary, words)
      field.value = picked.field
      return picked.line
    },
  }
}
