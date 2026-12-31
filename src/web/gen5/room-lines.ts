// What the bar says in Showdown's battle room about where to pick (#257). While Black 2 shows its
// top screen alone, the game's own menu lies on the screen that does not show, so the bar says to
// pick on Showdown's buttons, under the picture. With both screens the bar says to pick in the game
// while its menu is open and no other line speaks: in a low window the frame covers Showdown's
// buttons. While the game goes to the turn of a battle past turn 1 (#260), both views say to pick
// on Showdown.
import type { LiveProgress } from '../../gen5/hook.ts'
import type { ViewWord } from '../live/room-port.ts'
import { NEXT_HERE, PICK_HERE, PICK_LINES } from '../practice/live-said.ts'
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

/** Where to pick with both screens, at the open menu of the game, unless live play's line above it
 * speaks. A change of the scenery holds the menu in phase `playing`, and it takes no pick then. */
function inGameLine({ phase, menu }: Pick<LiveProgress, 'phase' | 'menu'>, above: string): string {
  if (phase !== 'menu' || above !== '') return ''
  return menu === 'turn' ? PICK_HERE : NEXT_HERE
}

/** Where the player picks now, or nothing while the status line says what goes on. `hasFile` tells
 * whether the game has its file: before that the game does not know how far the battle is. */
export function pickLine(
  view: ViewWord,
  progress: Pick<LiveProgress, 'phase' | 'menu' | 'going' | 'preview'> | undefined,
  hasFile: boolean,
  above = '',
): string {
  if (progress === undefined) return ''
  if (progress.going !== undefined) return roomWords(CATCHING_UP)
  if (view === 'both') return inGameLine(progress, above)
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
