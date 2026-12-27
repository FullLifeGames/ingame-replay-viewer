// What the bar says in Showdown's battle room while Black 2 shows its top screen alone (#257). The
// game's own menu lies on the screen that does not show, so the bar says where to pick: on
// Showdown's buttons, under the picture. With both screens the game asks by itself, and the bar
// keeps the lines that it had, save one: while the page presses keys, such as to close the first
// menu, the game's menu takes no press of the player, and the bar says that it comes back. While the
// game goes to the turn of a battle past turn 1 (#260), both views say to pick on Showdown.
import type { LiveProgress } from '../../gen5/hook.ts'
import type { ViewWord } from '../live/room-port.ts'
import { OWN_WAITS } from '../practice/live-said.ts'
import { roomWords } from '../live/room-words.ts'
import { CATCHING_UP, OWN_LINE } from './live-words.ts'

export const WAITS_BELOW = 'Pick your lead below. Black 2 starts at turn 1.'
export const TURN_BELOW = "Pick below, on Showdown's buttons."
export const NEXT_BELOW = "Pick your next Pokémon below, on Showdown's buttons."
/** The words of OWN_LINE in that view: no pick in the game replaces this one there. */
export const OWN_BELOW = OWN_WAITS

export const MENU_BACK = "Black 2's menu opens again soon."

/** Names the lead while the page has read a battle before turn 1 and the game has its file. */
const leadLine = ({ phase, preview }: Pick<LiveProgress, 'phase' | 'preview'>, hasFile: boolean) =>
  phase === 'waiting' && hasFile && preview ? WAITS_BELOW : ''

/** Where the player picks now, or when the game's menu takes a press again, or nothing while the
 * status line says what goes on. `hasFile` tells whether the game has its file: before that the
 * game does not know how far the battle is. */
export function pickLine(
  view: ViewWord,
  progress: Pick<LiveProgress, 'phase' | 'menu' | 'pressing' | 'going' | 'preview'> | undefined,
  hasFile: boolean,
): string {
  if (progress === undefined) return ''
  if (progress.going !== undefined) return roomWords(CATCHING_UP)
  if (view === 'both') return progress.phase === 'playing' && progress.pressing ? MENU_BACK : ''
  if (progress.phase !== 'menu') return leadLine(progress, hasFile)
  return progress.menu === 'turn' ? TURN_BELOW : NEXT_BELOW
}

/** Live play's line above the game, in the words of the room and of its view. A game that catches up
 * takes no pick in either view (`catchesUp`). */
export const aboveLine = (line: string, view: ViewWord, catchesUp = false): string =>
  (view === 'top' || catchesUp) && line === OWN_LINE ? OWN_BELOW : roomWords(line)
