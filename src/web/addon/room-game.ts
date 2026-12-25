// Which game a battle room gets (#247, #248), from the room's ID alone, which holds the format's ID:
// `battle-gen5ou-12`. Gen 5 gets Black 2, Gen 9 gets Emerald.
//
// A button shows only where the game's page can play: a battle with Team Preview, singles or, for
// Black 2 alone, doubles (`src/web/gen5/live-words.ts`, `src/web/live/emerald-start.ts`). So the
// formats whose teams the server generates get none, since they have no Team Preview, and neither do
// triples, rotation battles, free-for-alls and multi battles. Emerald also needs the player's whole
// team in the battle. The spec holds both rules against the simulator's formats. A page refuses the rest by name from the battle itself: a turn past the
// first, and for Black 2 a move Gen 5 lacks or a team that no IVs, EVs and nature give, for Emerald
// an Illusion in the player's team.
//
// The ID alone decides, so a new format whose ID the patterns do not know can get a button, and the
// page then refuses it by name.

import { BATTLE_ROOM } from '../../live/relay'
import { EMERALD_LIVE_PATH, LIVE_PAGE_PATH } from '../practice/live-names'
import { FRAME_HEIGHT, FRAME_WIDTH } from '../wasm/frame'
import { FIRST_SUSPENDING } from '../wasm/suspending'
import type { Screens } from './room-place'

export interface RoomGame {
  /** The name on the button and the frame's bar. */
  readonly name: string
  readonly screens: Screens
  /** The path of its live page on the page server. */
  readonly page: string
  /** In the frame the game runs in a browser that suspends a WebAssembly call alone
   * (`src/web/wasm/module-way.ts`). */
  readonly needsSuspension: boolean
}

export const BLACK2: RoomGame = {
  name: 'Black 2',
  screens: { count: 2, width: 256, height: 192 },
  page: LIVE_PAGE_PATH,
  needsSuspension: false,
}

export const EMERALD: RoomGame = {
  name: 'Emerald',
  screens: { count: 1, width: FRAME_WIDTH, height: FRAME_HEIGHT },
  page: EMERALD_LIVE_PATH,
  needsSuspension: true,
}

/** Gen 9's formats that Emerald does not play, by words of their IDs: first those that no game of
 * ours plays live or whose team Emerald cannot take, then the doubles. */
const EMERALD_UNPLAYED =
  /champions|random|hackmonscup|challengecup|1v1|bss|freeforall|triples|multi|draftfactory|brokencup|superstaffbros|chatbats/
const EMERALD_DOUBLES = /doubles|vgc|2v2|12switch|partnersincrime|metronomebattle/

/** Each generation's game, and the words in a format's ID that say its page does not play it. */
const GAMES = [
  {
    generation: 'gen5',
    game: BLACK2,
    notPlayed: /random|challengecup|hackmonscup|factory|triples|rotation|freeforall|multi/,
  },
  {
    generation: 'gen9',
    game: EMERALD,
    // Battle Factory has Team Preview here. 1v1 and Battle Stadium Singles (BSS) leave some of the
    // team at Team Preview.
    // Nothing has played a Champions format live, and Emerald's menus offer no Mega Evolution.
    notPlayed: new RegExp(`${EMERALD_UNPLAYED.source}|${EMERALD_DOUBLES.source}`),
  },
]

export function roomGame(room: string): RoomGame | undefined {
  if (!BATTLE_ROOM.test(room)) return undefined
  const format = room.split('-')[1] ?? ''
  const found = GAMES.find(({ generation }) => format.startsWith(generation))
  return found && !found.notPlayed.test(format) ? found.game : undefined
}

/** What stands in the button's place where the browser cannot run `game`. */
export function needsLine(game: string): string {
  const { firefox, chrome } = FIRST_SUSPENDING
  return `${game} needs ${firefox} or ${chrome}, or a later version.`
}
