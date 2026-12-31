// What the bar says in Showdown's battle room while Black 2 shows its top screen alone (#257). The
// game's own menu lies on the screen that does not show, so the bar says where to pick: on
// Showdown's buttons, under the picture. With both screens the game asks by itself, and the bar
// keeps the lines that it had. While the game goes to the turn of a battle past turn 1 (#260), both
// views say to pick on Showdown.
import type { LiveProgress } from '../../gen5/hook.ts'
import type { ViewWord } from '../live/room-port.ts'
import { PICK_LINES } from '../practice/live-said.ts'
import { roomWords } from '../live/room-words.ts'
import { BLACK2_WAY, CATCHING_UP } from './live-words.ts'

export const WAITS_BELOW = 'Pick your lead below. Black 2 starts at turn 1.'
export const TURN_BELOW = "Pick below, on Showdown's buttons."
export const NEXT_BELOW = "Pick your next Pokémon below, on Showdown's buttons."

/** The lines of a pick that stands, by where it was made: outside that view, and in it, where no
 * pick in the game replaces it. */
const STANDS = Object.values(PICK_LINES)

/** Each line that says a pick stands, so that no lead is asked for over it. */
const STANDING: ReadonlySet<string> = new Set([
  ...STANDS.map(({ waits }) => waits),
  ...Object.values(BLACK2_WAY).flatMap(({ starting, catching }) => [starting, catching]),
])

/** Names the lead while the page has read a battle before turn 1, the game has its file and no
 * pick stands on Showdown (`above`, live play's line over the game, #270). */
function leadLine(
  { phase, preview }: Pick<LiveProgress, 'phase' | 'preview'>,
  hasFile: boolean,
  above: string,
): string {
  return phase === 'waiting' && hasFile && preview && !STANDING.has(above) ? WAITS_BELOW : ''
}

/** Where the player picks now, or nothing while the status line says what goes on or the game asks
 * by itself. `hasFile` tells whether the game has its file: before that the
 * game does not know how far the battle is. */
export function pickLine(
  view: ViewWord,
  progress: Pick<LiveProgress, 'phase' | 'menu' | 'going' | 'preview'> | undefined,
  hasFile: boolean,
  above = '',
): string {
  if (progress === undefined) return ''
  if (progress.going !== undefined) return roomWords(CATCHING_UP)
  if (view === 'both') return ''
  // A change of the scenery holds the menu in phase `playing`, and the player still has to pick.
  if (progress.phase !== 'menu' && progress.menu === undefined)
    return leadLine(progress, hasFile, above)
  return progress.menu === 'turn' ? TURN_BELOW : NEXT_BELOW
}

/** Live play's line above the game, in the words of the room and of its view: the top screen takes
 * no pick. */
export function aboveLine(line: string, view: ViewWord): string {
  const pick = view === 'top' ? STANDS.find(({ menu }) => menu === line) : undefined
  return pick ? pick.waits : roomWords(line)
}
