// What both games' live pages say of a battle that is past turn 1 when they come to it (#260), by the
// game's name: that the game catches up, and why it cannot (../../live/first-unknown.ts).
import type { FirstUnknown, FirstUnknownError } from '../../live/first-unknown.ts'

/** The status line while `game` goes to the battle's turn. */
export const catchingUpLine = (game: string) =>
  `${game} is catching up. Pick in your Showdown tab meanwhile.`

/** The status line while a battle past turn 1 asks the other player alone, before `game` can go to
 * its turn: the player's party comes with their own next request. */
export const waitsLine = (game: string) =>
  `Waiting for the other player. ${game} catches up at your next pick.`

/** What hides the battle's first request, by the Pokémon `who` of the player's. */
const FIRST_WHY: Readonly<Record<FirstUnknown, (who: string) => string>> = {
  disguise: (who) => `your ${who}'s disguise hides who came in`,
  alike: (who) => `you have two Pokémon named ${who}`,
  forme: (who) => `your ${who} changed its forme`,
  item: (who) => `the battle's log does not show what item your ${who} held at the start`,
  copied: (who) => `your ${who} copied moves`,
  order: (who) => `the battle's log does not show when your ${who} came in`,
  party: () => "the battle's log does not show how your party got into its order",
}

/** Why `game` does not come to the turn of a battle past turn 1. */
export const lateLine = (game: string, { why, who }: FirstUnknownError) =>
  `${game} cannot catch up with this battle, because ${FIRST_WHY[why](who)}. Go on in your Showdown tab.`
