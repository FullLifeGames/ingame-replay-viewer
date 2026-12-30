// The game in Showdown's battle room, from the add-on's side (#247): the button over the scene, the
// frame with our live page, the switch between the game and Showdown's view, and the focus. It
// looks at the page once per animation frame while there is a button or a frame to show, since both
// of Showdown's clients move, scale and rebuild the scene without a word to us.
//
// The button and the frame belong to the followed battle's room alone, also when the server gives
// that room another ID. "Play in Black 2" shows up to turn 1. In a tab that came later, such as
// after a reload, or that does not know the turn, it stays until the battle ends (#260). "Play in
// Emerald" also asks for a page of Emerald that the server names, and in a browser that cannot run
// it a sentence stands in its place, which cannot be pressed. The frame outlasts its battle's end
// and goes with its room, with the press in a second battle, or at "Close the game" in the page,
// which knows when the game is over. A frame whose page has not joined also goes once the tab
// follows another battle, since its join would take that one. Out of sight it only hides, and the
// game runs on.
//
// Before turn 1 the lead's buttons must stay free, and at a later turn the move buttons until our
// page has a game to show. Where Showdown draws them into the scene, the frame clears the view by
// itself from the press on, until our page says that it has something for the player
// (room-wait.ts), and again while its game waits for the battle. The button takes the player back
// to the frame, and one brought back that way stays.
//
// Who has the focus gets the keys. The game takes it at a press of the button, and keeps the wish
// until its page answers, unless the chat holds text. It takes it once when the battle begins,
// unless the player is typing, and again when the room comes back into sight if it had it when the
// player left. While the page shows the top screen alone the player picks among Showdown's buttons
// (#257): the frame ends above them, takes no focus and shows no line. What the look finds of the
// buttons' place goes to the page of a game with two screens. Where the page asks for it and the
// room has the place, the frame stands larger, and the chat and the buttons make way (room-grow.ts,
// #268). Nothing of the battle goes to the frame here: the page joins by itself over the port (ADR
// 0011).
//
// This module decides; what it sees and does goes through `ViewParts` (room-screen.ts).

import type { Followed as Battle } from '../../live/follow'
import { RELAY_KEYS, sameBattle } from '../../live/relay'
import { type Buttons, ROOM_BAR } from '../live/room-port'
import { addonOf } from './page'
import type { FrameHeard, FramePlace, ViewFrame } from './room-frame'
import type { RoomHalf } from './room-half'
import { needsLine, roomGame } from './room-game'
import type { RoomGame } from './room-game'
import { growFrame, type Growing, heardSize, tellGrowth, UNGROWN } from './room-grow'
import { buttonPlace, cutAbove, placeRoom } from './room-place'
import type { Box, RoomView, Size, Stand } from './room-place'
import type { ShowdownSound } from './room-sound'
import { reachOf, screensOf } from './room-stand'
import {
  awaitsView,
  heardView,
  tellAgain,
  tellButtons,
  tellEnd,
  tellStand,
  type Told,
  UNTOLD,
} from './room-tell'
import { type Begin, begins, keepsClear, REJOIN_MS } from './room-wait'
import type { Column } from './room-wide'

export type { Battle }

/** A battle room that Showdown shows. */
export interface RoomSight {
  readonly scene: Box
  readonly room: Box
  /** The focus lies in the room, such as in its chat field. */
  readonly focused: boolean
  /** Showdown's controls lie over the scene, where our frame would cover them. */
  readonly overlaid: boolean
  /** Where the controls of a request or of a wait stand; none while neither shows. */
  readonly buttons?: Buttons | undefined
  /** A button shows under the scene and neither of those, such as Skip (room-stand.ts). */
  readonly bare?: boolean
  /** The chat with the controls begins right under the scene, with no free strip between. */
  readonly flush?: boolean
}

export interface ViewButton {
  /** One line or more. */
  readonly text: string
  readonly left: number
  readonly top: number
  /** How much it shrinks with the scene. */
  readonly scale: number
  /** None where the text is a sentence that cannot be pressed. */
  readonly press?: () => void
}

export interface ViewParts {
  readonly half: RoomHalf
  /** The battle room `room` while Showdown shows it. */
  sight(room: string): RoomSight | undefined
  /** The player is typing in a text field of the page, such as a chat. */
  typing(): boolean
  /** The window's size. */
  size(): Size
  /** The monitor's pixels to each CSS pixel, by its scale and the page's zoom. */
  ratio(): number
  /** Gives a room the column of a larger frame, or takes it back (room-wide.ts). */
  widen(column: Column | undefined): void
  /** Whether the client still has the room. */
  holds(room: string): boolean
  /** Shows the button, or none. */
  button(button: ViewButton | undefined): void
  /** The browser can suspend a WebAssembly call, which the frame of some games needs. */
  readonly suspends: boolean
  /** Whether the add-on knows an address of `game`'s page. */
  serves(game: RoomGame): boolean
  frame(game: RoomGame, heard: FrameHeard): ViewFrame
  readonly sound: ShowdownSound
  /** Calls `look` at the next animation frame. */
  nextLook(look: () => void): void
  readonly now: () => number
}

/** The frame that is there, for its one room. */
interface Held extends Begin, Told, Growing {
  /** The server may give the room another ID. */
  room: string
  readonly frame: ViewFrame
  /** The player went back to Showdown's view. */
  off: boolean
  /** The page's game waits for the battle to begin; not known before the page's first word. */
  waits: boolean | undefined
  /** When the page answered its last load. */
  answeredAt: number | undefined
  /** The player brought a cleared frame back, which then stays in sight. */
  stays: boolean
  /** The frame is away by itself, off the lead's buttons. */
  cleared: boolean
  /** The battle began for the frame (room-wait.ts), so it reaches the room's foot. */
  begun: boolean
  shown: boolean
  /** The game had the keys when it was last in sight, or gets them once it is. */
  keys: boolean
  /** Since when the client has no such room. */
  goneAt: number | undefined
  /** The page pressed "Join my battle". It takes the press back at the battle's end. */
  joined: boolean
}

interface View {
  readonly parts: ViewParts
  battle: Battle | undefined
  held: Held | undefined
  looking: boolean
}

/** The game the followed battle can start in now: up to turn 1, or at any turn in a tab that came
 * late, with no frame of its own, and with a page that the server names. */
function offered({ parts, battle, held }: View): { room: string; game: RoomGame } | undefined {
  if (battle === undefined || battle.ended) return undefined
  const { room, turn, late } = battle
  if (turn > 1 && !late) return undefined
  const game = held?.room === room ? undefined : roomGame(room)
  return game && parts.serves(game) ? { room, game } : undefined
}

/** The place of a frame over a room in sight; none where nothing of it would show. */
function placeOf(
  { parts }: View,
  { scene, room }: RoomSight,
  shown: Pick<RoomView, 'screens' | 'begun' | 'under'>,
  stand?: Stand,
): FramePlace | undefined {
  const window = parts.size()
  const placed = placeRoom({ scene, room, window, bar: ROOM_BAR, ...shown }, stand)
  if (placed === undefined) return undefined
  const cut = cutAbove(placed.frame, room)
  return cut < placed.frame.height ? { frame: placed.frame, cut } : undefined
}

/** Whether the frame's room is closed. A rejoin of the add-on's own closes it for a moment. */
function isClosed({ parts, battle }: View, held: Held): boolean {
  if (parts.holds(held.room)) {
    held.goneAt = undefined
    return false
  }
  held.goneAt ??= parts.now()
  return battle?.room !== held.room || parts.now() - held.goneAt >= REJOIN_MS
}

/** Hides the frame; the game runs on, silent, and no key reaches it. `size` is the one the frame has
 * as long as the battle has not begun for it. Once it has, the frame can come back higher. */
function hide({ parts }: View, held: Held, size?: Size): void {
  held.frame.hide(size)
  parts.widen(undefined)
  if (!held.shown) return
  held.shown = false
  held.frame.say('hidden')
  if (held.frame.focused()) held.frame.blur()
  held.frame.line(false)
  parts.sound.restore()
}

/** Shows the frame at its place and keeps in mind who has the keys. */
function show({ parts }: View, held: Held, at: FramePlace, chat: boolean): void {
  held.frame.place(at)
  parts.sound.hush()
  // The player picks among Showdown's buttons, so no key is the game's.
  if (held.view === 'top') held.keys = false
  if (!held.shown) {
    held.shown = true
    held.frame.say('shown')
    if (held.keys) held.frame.focus()
  } else if (held.frame.focused()) held.keys = held.view !== 'top'
  // Before the page answered, the frame cannot take the focus, so an empty chat that holds it says
  // nothing of the player's wish.
  else if (chat && (held.answeredAt !== undefined || parts.typing())) held.keys = false
  held.frame.line(held.keys && held.frame.focused())
}

/** At the battle's begin the game takes the keys: the player picked the lead among Showdown's
 * buttons, which left the focus on its page. */
function takeKeys({ parts }: View, held: Held): void {
  if (held.view === 'top' || parts.typing()) return
  held.keys = true
  held.frame.focus()
  held.frame.line(held.frame.focused())
}

/** Takes the frame down, and back what the page got: its press counts no longer. */
function drop(view: View, held: Held): void {
  hide(view, held)
  held.frame.remove()
  view.held = undefined
  addonOf(view.parts.half.store, view.parts.now).leave()
}

/** Whether the frame is away from its room in sight: the player sent it, or it makes way for
 * Showdown's buttons in the scene, also while none show between two requests. A frame that comes
 * back by itself leaves a typing player the keys. */
function isAway({ parts }: View, held: Held, { overlaid }: RoomSight): boolean {
  const inScene = overlaid || held.buttons === 'inside'
  const clear = !held.begun && !held.stays && inScene && keepsClear(held, parts.now())
  if (!clear && held.cleared && parts.typing()) held.keys = false
  held.cleared = clear
  return held.off || clear
}

/** What the frame shows now, as its place depends on it. */
const shownOf = (held: Held, sight: RoomSight) => {
  const { game, view, begun, stand } = held
  const screens = screensOf(game.screens, awaitsView(held) ? 'top' : view)
  return { screens, begun, under: reachOf(screens, sight, stand) }
}

/** The frame's part of a look; the scene that takes the button back to the game, if it shows. */
function followFrame(view: View, held: Held): Box | undefined {
  const { battle, parts } = view
  const starts = begins(held, battle, parts.now())
  const sight = parts.sight(held.room)
  tellButtons(held, sight, parts.size())
  tellStand(held, parts.size())
  tellEnd(held, battle)
  const at = sight && placeOf(view, sight, shownOf(held, sight), held.stand)
  if (sight === undefined || at === undefined) {
    hide(view, held)
    return undefined
  }
  if (isAway(view, held, sight)) {
    // A frame that makes way by itself may never have had a place, and comes back by itself.
    hide(view, held, held.cleared ? at.frame : undefined)
    return sight.scene
  }
  show(view, held, growFrame(parts, held, sight, at), sight.focused)
  if (starts) takeKeys(view, held)
  return undefined
}

/** The scene that takes the button that starts the game in the followed battle's room, if it shows:
 * where the frame would show too. */
function offerScene(view: View, offer: ReturnType<typeof offered>): Box | undefined {
  const sight = offer && view.parts.sight(offer.room)
  return sight && placeOf(view, sight, { screens: offer.game.screens, begun: false }) && sight.scene
}

/** The button that starts `offer` over `scene`, or the sentence in its place. */
function startButton(
  view: View,
  { room, game }: NonNullable<ReturnType<typeof offered>>,
  scene: Box,
): ViewButton {
  const place = buttonPlace(scene)
  if (game.needsSuspension && !view.parts.suspends) return { text: needsLine(game.name), ...place }
  const press = () => {
    begin(view, room, game)
  }
  return { text: `Play in ${game.name}`, ...place, press }
}

/** The words on the way back to the game. While the game goes to the battle's turn, the page says so
 * in its bar, which is away with the frame, so the button says it too (#270). */
function backWords({ battle }: View, { game: { name }, room, waits }: Held): string {
  const going = waits === true && battle?.room === room && battle.turn > 1
  return going ? `Back to ${name}\n${name} is catching up.` : `Back to ${name}`
}

/** One look at the page: the frame and the button, each where it belongs now. */
function look(view: View): void {
  if (view.held !== undefined && isClosed(view, view.held)) drop(view, view.held)
  const { held, parts } = view
  const back = held && followFrame(view, held)
  const offer = offered(view)
  const start = offerScene(view, offer)
  if (offer !== undefined && start !== undefined) {
    parts.button(startButton(view, offer, start))
  } else if (held !== undefined && back !== undefined) {
    const press = () => {
      // Only a press that brings a cleared frame back keeps it: one before that asked for no stay.
      Object.assign(held, { off: false, stays: held.stays || held.cleared, keys: true })
      look(view)
    }
    parts.button({ text: backWords(view, held), ...buttonPlace(back), press })
  } else parts.button(undefined)
}

/** The player's press in `room`: the frame opens there, in place of one in another room. */
function begin(view: View, room: string, game: RoomGame): void {
  if (view.held !== undefined) drop(view, view.held)
  const frame = view.parts.frame(game, {
    answered: () => {
      held.answeredAt = view.parts.now()
      if (!held.shown) frame.say('hidden')
      else if (held.keys) frame.focus()
      tellAgain(held)
      tellGrowth(held)
    },
    back: () => {
      held.off = true
      look(view)
    },
    closed: () => {
      if (view.held === held) drop(view, held)
      look(view)
    },
    silent: () => {
      held.waits = false
    },
    waits: (on) => {
      held.waits = on
      if (on === undefined) held.answeredAt = undefined
    },
    answers: () => {
      held.answers = true
    },
    view: (word) => {
      heardView(held, word)
    },
    stand: (word) => {
      held.asked = word
    },
    size: (word) => {
      heardSize(held, word)
    },
  })
  const held: Held = {
    room,
    game,
    frame,
    off: false,
    waits: frame.pageless === true ? false : undefined,
    answeredAt: undefined,
    stays: false,
    cleared: false,
    lead: false,
    begun: false,
    ...UNTOLD,
    ...UNGROWN,
    shown: false,
    keys: true,
    goneAt: undefined,
    joined: false,
  }
  view.held = held
  look(view)
}

/** Looks at each animation frame for as long as there is something to show. */
function keepLooking(view: View): void {
  if (view.looking) return
  view.looking = true
  const next = () => {
    look(view)
    view.looking = view.held !== undefined || offered(view) !== undefined
    if (view.looking) view.parts.nextLook(next)
  }
  view.parts.nextLook(next)
}

/** Starts the room's view on Showdown's page. */
export function startRoomView(parts: ViewParts): void {
  const view: View = { parts, battle: parts.half.followed(), held: undefined, looking: false }
  parts.half.store.listen(RELAY_KEYS.wanted, (value) => {
    if (value !== undefined && view.held !== undefined) view.held.joined = true
  })
  parts.half.onFollowed((battle) => {
    view.battle = battle
    const { held } = view
    if (held && battle && sameBattle(battle.room, held.room)) held.room = battle.room
    // At once, not at the next look: the page's join may be on its way.
    if (held?.joined === false && battle !== undefined && battle.room !== held.room) {
      drop(view, held)
    }
    keepLooking(view)
  })
  keepLooking(view)
}
