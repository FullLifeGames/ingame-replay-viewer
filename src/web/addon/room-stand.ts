// Where Showdown's buttons stand and what our page shows, for the frame's place (#257). Black 2's
// top screen alone leaves the buttons under the scene free, so the player picks there. The page
// decides which screens show; it needs to know from the add-on whether those buttons are free at
// all, since Showdown's new client can draw them into the scene.
//
// Both clients take the buttons away between two requests, and the new one its controls in the
// scene too. So a look tells where they are only while a request is open, and the last answer
// stays.

import type { Buttons, ViewWord } from '../live/room-port'
import { type Box, SCENE_WIDTH, type Screens } from './room-place'

/** Where the buttons stand after a look that found them at `now`, or found none. */
export const buttonsOf = (last: Buttons | undefined, now: Buttons | undefined) => now ?? last

/** The screens that our page shows of a game's `screens`: `view` is its last word on that. A page
 * that says nothing of it shows them all. */
export const screensOf = (screens: Screens, view: ViewWord | undefined): Screens =>
  view === 'top' ? { ...screens, count: 1 } : screens

/** How far under Showdown's scene the frame of the top screen reaches without covering a button:
 * - 7 px at a scene of full width, since the old client's timer button begins right there;
 * - to the scene's foot at a scaled one;
 * - 2 px less where the chat with the controls begins right under the scene, as in half a screen's
 *   window of the new client: the button of the chat's list stands that far into the scene.
 * None for a page that shows no such view: the frame then keeps its own rule (room-place.ts). */
export function reachOf(
  view: ViewWord | undefined,
  { scene, flush = false }: { readonly scene: Box; readonly flush?: boolean },
): number | undefined {
  if (view !== 'top') return undefined
  if (flush) return -2
  return scene.width >= SCENE_WIDTH ? 7 : 0
}
