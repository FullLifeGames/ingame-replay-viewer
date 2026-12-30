// What the add-on tells the page in the battle room's frame (room-port.ts): where Showdown's buttons
// stand and where both screens do, for a game of two screens (#257), and that the battle ended
// (#260). Each word goes once per change, and again to a page that answers anew.
//
// The page answers each word on the buttons with the screens it shows (../live/room-views.ts), and a
// page that is busy with the game takes up to half a second for it. In a low window it shows both
// screens because it must; once the window grew, both would lie over the buttons that now stand
// under the scene. So until its answer there the frame keeps the top screen's place (#270).
// The page speaks of its screens at a press of the player's too, and such a word can come in late,
// while the add-on waits. So the page says the add-on's own word again before each answer.

import type { Buttons, StandWord, ToPage, ViewWord } from '../live/room-port'
import type { Battle, RoomSight } from './room-view'
import type { RoomGame } from './room-game'
import type { Size, Stand } from './room-place'
import { buttonsOf, standOf } from './room-stand'

/** What the frame's page heard, and what it asked for. */
export interface Told {
  readonly room: string
  readonly game: RoomGame
  readonly frame: { say(word: ToPage): void }
  /** The page's last word on the screens it shows; none from Emerald's page and an older one. */
  view: ViewWord | undefined
  /** The words on the buttons that the page has not answered yet, those before its first answer
   * among them. */
  unanswered: number
  /** Whether the page's next word on its screens is an answer; unknown of a page that never says so,
   * such as an older one, whose every word counts as one. */
  answers: boolean | undefined
  /** The page's last word on where both screens stand, and where they stand by it; none for a page
   * that says nothing of it. */
  asked: StandWord | undefined
  stand: Stand | undefined
  /** Where Showdown's buttons stood at the last look that found any. */
  buttons: Buttons | undefined
  /** The window's height when they last stood in the scene. */
  insideAt: number
  /** The page heard that the battle ended (#260). */
  ended: boolean
}

/** What a frame's page heard and asked for as the frame opens. */
export const UNTOLD = {
  view: undefined,
  unanswered: 0,
  answers: undefined,
  asked: undefined,
  stand: undefined,
  buttons: undefined,
  insideAt: 0,
  ended: false,
} satisfies Partial<Told>

/** Says where the buttons stand to the page of a game with two screens, which owes an answer from
 * then on. */
function sayButtons(held: Told): void {
  if (held.game.screens.count === 1 || held.buttons === undefined) return
  held.frame.say(held.buttons)
  held.unanswered += 1
}

/** Keeps where Showdown's buttons stand, and says it once per change. */
export function tellButtons(held: Told, sight: RoomSight | undefined, { height }: Size): void {
  const now = buttonsOf(held.buttons, sight, height > held.insideAt)
  if (sight?.buttons === 'inside') held.insideAt = height
  if (now === held.buttons) return
  held.buttons = now
  sayButtons(held)
}

/** The page said which of the game's screens it shows. */
export function heardView(held: Told, view: ViewWord): void {
  held.view = view
  if (held.answers === false) return
  held.unanswered = Math.max(0, held.unanswered - 1)
  if (held.answers) held.answers = false
}

/** The buttons stand under the scene, and the page has not said yet which screens it shows there. A
 * page that never said which it shows may be an older one, which answers nothing. */
export const awaitsView = ({ buttons, view, unanswered }: Told): boolean =>
  buttons === 'under' && view !== undefined && unanswered > 0

/** Tells a page that asks where both screens stand, once per change. */
export function tellStand(held: Told, window: Size): void {
  const now = standOf(held.asked, window, held.buttons)
  if (now === held.stand) return
  held.stand = now
  if (now) held.frame.say(now)
}

/** Tells the page once that its battle ended: one that still asks for its game file has not joined. */
export function tellEnd(held: Told, battle: Battle | undefined): void {
  if (held.ended || battle?.room !== held.room || !battle.ended) return
  held.ended = true
  held.frame.say('ended')
}

/** Tells a page that just answered all of it: it may have loaded anew. */
export function tellAgain(held: Told): void {
  held.unanswered = 0
  held.answers = undefined
  sayButtons(held)
  if (held.stand !== undefined) held.frame.say(held.stand)
  if (held.ended) held.frame.say('ended')
}
