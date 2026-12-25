// What the bar says in Showdown's battle room while Black 2 shows its top screen alone (#257). The
// game's own menu lies on the screen that does not show, so the bar says where to pick: on
// Showdown's buttons, under the picture. With both screens the game asks by itself, and the bar
// keeps the lines that it had.
import type { LiveProgress } from '../../gen5/hook.ts'
import type { ViewWord } from '../live/room-port.ts'
import { roomWords } from '../live/room-words.ts'
import { OWN_LINE } from './live-words.ts'

export const WAITS_BELOW = 'Pick your lead below. Black 2 starts at turn 1.'
export const TURN_BELOW = "Pick below, on Showdown's buttons."
export const NEXT_BELOW = "Pick your next Pokémon below, on Showdown's buttons."
/** The words of OWN_LINE in that view: no pick in the game replaces this one there. */
export const OWN_BELOW = 'You picked on Showdown. Waiting for the other player.'

/** Where the player picks now, or nothing while the status line says what goes on. `hasFile` tells
 * whether the game has its file: before that the game does not know how far the battle is. */
export function pickLine(
  view: ViewWord,
  progress: Pick<LiveProgress, 'phase' | 'menu'> | undefined,
  hasFile: boolean,
): string {
  if (view === 'both' || progress === undefined) return ''
  if (progress.phase === 'waiting') return hasFile ? WAITS_BELOW : ''
  if (progress.phase !== 'menu') return ''
  return progress.menu === 'turn' ? TURN_BELOW : NEXT_BELOW
}

/** Live play's line above the game, in the words of the room and of its view. */
export const aboveLine = (line: string, view: ViewWord): string =>
  view === 'top' && line === OWN_LINE ? OWN_BELOW : roomWords(line)
