// Which game a battle room gets (#247, #248), from the room's ID alone, which holds the format's ID:
// `battle-gen5ou-12`. Gen 5 gets Black 2, Gen 9 and Gen 8's Random Battle get Emerald.
//
// A button shows only where the game's page can play: a battle with Team Preview, singles or
// doubles (`src/web/gen5/live-words.ts`, `src/web/live/emerald-start.ts`), and the random formats
// of `src/live/random-formats.ts` too, each in the game whose list names it, whatever its
// generation. So other random battles get none, and neither do triples, rotation battles,
// free-for-alls and multi battles. The spec holds this rule against the simulator's formats. The
// format's ID alone decides: a new format that the patterns here do not know can get a button, and
// the page then refuses it by name. A page refuses from the battle itself too: Black 2's a move
// Gen 5 lacks or a team that no IVs, EVs and nature give, and both a battle past turn 1 whose first
// request nobody can tell (#260).

import { randomGame } from '../../live/random-formats'
import { BATTLE_ROOM, formatOfRoom } from '../../live/relay'
import { EMERALD_LIVE_PATH, LIVE_PAGE_PATH } from '../practice/live-names'
import { FRAME_HEIGHT, FRAME_WIDTH } from '../wasm/frame'
import { FIRST_SUSPENDING } from '../wasm/suspending'
import type { Screens } from './room-place'

export interface RoomGame {
  /** The name on the button and the frame's bar. */
  readonly name: string
  readonly screens: Screens
  /** The height that Showdown's buttons take under a larger frame (room-large.ts): those of a move
   * request in the client that draws them higher, with a few pixels to spare. In a double the new
   * client's request for the second Pokémon has one line more than the first, "X will use Y.".
   * Measured there: 164 px for the first and 188 px for the second (Gen 5), 192 px and 216 px
   * (Gen 9, with Terastallization). The old client takes 151 px and 206 px for the second. */
  readonly controls: number
  /** The path of its live page on the page server. */
  readonly page: string
  /** In the frame the game runs in a browser that suspends a WebAssembly call alone
   * (`src/web/wasm/module-way.ts`). */
  readonly needsSuspension: boolean
}

export const BLACK2: RoomGame = {
  name: 'Black 2',
  screens: { count: 2, width: 256, height: 192 },
  controls: 196,
  page: LIVE_PAGE_PATH,
  needsSuspension: false,
}

export const EMERALD: RoomGame = {
  name: 'Emerald',
  screens: { count: 1, width: FRAME_WIDTH, height: FRAME_HEIGHT },
  controls: 230,
  page: EMERALD_LIVE_PATH,
  needsSuspension: true,
}

/** The game of each list of random formats. */
const LISTED = { emerald: EMERALD, black2: BLACK2 }

/** Each generation's game, and the words in a format's ID that say its page does not play it. The
 * lists of random formats go before this table. */
const GAMES = [
  {
    generation: 'gen5',
    game: BLACK2,
    notPlayed: /random|challengecup|hackmonscup|factory|triples|rotation|freeforall|multi/,
  },
  {
    generation: 'gen9',
    game: EMERALD,
    // Champions formats with Team Preview play as the others. The last four are formats of the
    // pinned server without Team Preview that the simulator's list lacks. Battle Factory has Team
    // Preview here.
    notPlayed:
      /random|hackmonscup|challengecup|freeforall|triples|multi|draftfactory|brokencup|superstaffbros|chatbats/,
  },
]

export function roomGame(room: string): RoomGame | undefined {
  if (!BATTLE_ROOM.test(room)) return undefined
  const format = formatOfRoom(room)
  const listed = randomGame(format)
  if (listed !== undefined) return LISTED[listed]
  const found = GAMES.find(({ generation }) => format.startsWith(generation))
  return found === undefined || found.notPlayed.test(format) ? undefined : found.game
}

/** What stands in the button's place where the browser cannot run `game`. */
export function needsLine(game: string): string {
  const { firefox, chrome } = FIRST_SUSPENDING
  return `${game} needs ${firefox} or ${chrome}, or a later version.`
}
