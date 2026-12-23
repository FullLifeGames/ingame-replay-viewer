// The words of the turns (#217): the field, the steps and a link's turn on the viewer. The status
// line and the panel take them from here (status.ts).

export const PRESS_START = 'Press Start to play it.'

/** The panel's turn line, on both pages (#220). */
export const turnLine = (turn: number): string => `Turn ${String(turn)}`

/** The panel's turn line while a run goes to its turn. */
export const goingText = (turn: number): string => `Going to turn ${String(turn)}`

/** The turn a run started at, as part of its line; nothing for a run from the beginning. */
export const fromTurn = (turn: number | undefined): string =>
  turn === undefined || turn === 0 ? '' : ` from turn ${String(turn)}`

const ends = (last: number): string =>
  last > 0 ? `ends in turn ${String(last)}` : 'ends before turn 1'

/** A turn that the replay `label` lacks: its last turn is `last`. */
export const pastEndLine = (label: string, turn: number, last: number): string =>
  `${label} ${ends(last)}, so it has no turn ${String(turn)}.`

/** A pick by a link with a turn. */
export const pickedTurnLine = (label: string, turn: number): string =>
  `Picked ${label},${fromTurn(turn)}. ${PRESS_START}`

/** A pick by a link whose turn lies past the end. */
export const pickedPastEndLine = (label: string, turn: number, last: number): string =>
  `Picked ${label}. It ${ends(last)}, so it has no turn ${String(turn)}. Press Start to play it from the beginning.`
