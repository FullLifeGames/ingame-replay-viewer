// Which game a battle room gets (#247), from the room's ID alone, which holds the format's ID:
// `battle-gen5ou-12`. Black 2 gets Gen 5. Gen 9 gets no game until Emerald stands in the room.
//
// A button shows only where the Gen 5 page can play (`src/web/gen5/live-words.ts`): a battle with
// Team Preview, singles or doubles. So the formats whose teams the server generates get none, since
// they have no Team Preview (random battles, Challenge Cup, Hackmons Cup, Battle Factory), and
// neither do triples, rotation battles, free-for-alls and multi battles. The spec holds this
// against the simulator's Gen 5 formats. The page refuses the rest by name from the battle itself:
// a turn past the first, a move Gen 5 lacks, and a team that no IVs, EVs and nature give.

import { BATTLE_ROOM } from '../../live/relay'
import type { Screens } from './room-place'

export interface RoomGame {
  /** The name on the button and the frame's bar. */
  readonly name: string
  readonly screens: Screens
}

export const BLACK2: RoomGame = { name: 'Black 2', screens: { count: 2, width: 256, height: 192 } }

/** The words in a format's ID that say the Gen 5 page does not play it. */
const NOT_PLAYED = /random|challengecup|hackmonscup|factory|triples|rotation|freeforall|multi/

export function roomGame(room: string): RoomGame | undefined {
  if (!BATTLE_ROOM.test(room)) return undefined
  const format = room.split('-')[1] ?? ''
  return format.startsWith('gen5') && !NOT_PLAYED.test(format) ? BLACK2 : undefined
}
