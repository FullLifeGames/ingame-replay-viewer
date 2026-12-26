// What the frame waits for. Whether the frame must leave Showdown's buttons free for its page
// (room-view.ts, #260). From the press on it does, since the page has not said yet what it has for
// the player. The page says `waiting` or `show` over its port as soon as it has it
// (../live/room-waits.ts). A page of an older build says only `waiting`, once its game has the
// file, so a page that answered and then said nothing gets the frame after a moment.
//
// A frame that was there before turn 1 is the game's from that turn on. One that opened later
// stands before a game that still has to start or to catch up, so for it the battle begins with the
// page's `show`, and waits again if the page then says so, as it does between its prompt and the
// game.

import type { Followed } from '../../live/follow'

/** How long after its answer a page may say nothing of its wait. */
const SILENT_MS = 1000

/** How long a room may be gone while the add-on leaves and joins it again (`tab-rejoin.ts`). */
export const REJOIN_MS = 10_000

/** What the page said of its wait. */
interface PageWait {
  readonly waits: boolean | undefined
  readonly answeredAt: number | undefined
}

export function keepsClear(page: PageWait, now: number): boolean {
  if (page.waits !== undefined) return page.waits
  return page.answeredAt === undefined || now - page.answeredAt < SILENT_MS
}

/** The frame's part of the battle. */
export interface Begin extends PageWait {
  readonly room: string
  /** The frame was there before turn 1. */
  lead: boolean
  /** The battle began for the frame. */
  begun: boolean
}

/** Notes whether the battle began for the frame, after a look at the followed `battle`; true at the
 * look at which it does. While the tab joins anew it knows no turn, and nothing changes. */
export function begins(held: Begin, battle: Followed | undefined, now: number): boolean {
  if (battle?.room !== held.room) return false
  if (battle.turn === 0) {
    if (!battle.late) held.lead = true
    return false
  }
  const before = held.begun
  held.begun = held.lead || !keepsClear(held, now)
  return held.begun && !before
}
