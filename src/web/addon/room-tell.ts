// What the add-on tells the page in the battle room's frame (room-port.ts): where Showdown's buttons
// stand and where both screens do, for a game of two screens (#257), and that the battle ended
// (#260). Each word goes once per change, and again to a page that answers anew.

import type { Buttons, StandWord, ToPage } from '../live/room-port'
import type { Battle, RoomSight } from './room-view'
import type { RoomGame } from './room-game'
import type { Size, Stand } from './room-place'
import { buttonsOf, standOf } from './room-stand'

/** What the frame's page heard, and what it asked for. */
export interface Told {
  readonly room: string
  readonly game: RoomGame
  readonly frame: { say(word: ToPage): void }
  /** The page's last word on where both screens stand, and where they stand by it; none for a page
   * that says nothing of it. */
  asked: StandWord | undefined
  stand: Stand | undefined
  /** Where Showdown's buttons stood at the last open request. */
  buttons: Buttons | undefined
  /** The page heard that the battle ended (#260). */
  ended: boolean
}

/** Tells the page of a game with two screens where Showdown's buttons stand, once per change. */
export function tellButtons(held: Told, sight: RoomSight | undefined): void {
  const now = buttonsOf(held.buttons, sight?.buttons)
  if (held.game.screens.count === 1 || now === undefined || now === held.buttons) return
  held.buttons = now
  held.frame.say(now)
}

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
export function tellAgain({ frame, buttons, stand, ended }: Told): void {
  if (buttons !== undefined) frame.say(buttons)
  if (stand !== undefined) frame.say(stand)
  if (ended) frame.say('ended')
}
