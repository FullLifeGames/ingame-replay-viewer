// The two views of a game with two screens in Showdown's battle room (#257): its top screen alone
// over Showdown's scene, with Showdown's own buttons free under it, or both screens, where the
// player picks in the game. The add-on knows where Showdown's buttons stand, and says so over the
// port (room-port.ts); this module knows the player's choice and the full screen, decides, and
// tells the add-on, which gives the frame its place. Until the add-on said that the buttons stand
// under the scene the page shows both: an older add-on never says it, and lays the frame over them.
//
// In the top screen's view the game takes no key and no tap, since a pick there would lie on the
// screen that does not show: its place in the page is `inert`. A press on the picture leaves the
// focus where it was, such as in Showdown's chat.
import type { Port } from '../addon/port-store.ts'
import { element } from '../practice/elements.ts'
import { type Buttons, sayWord, type ViewWord } from './room-port.ts'

/** What a game with two views gives the page. */
export interface GameViews {
  /** The game's place in the page, which takes its keys and taps. */
  readonly place: HTMLElement
  /** The page shows `view` from now on. */
  turned(view: ViewWord): void
}

interface Now {
  /** Where Showdown's buttons stand; none before the add-on said it. */
  readonly buttons: Buttons | undefined
  readonly full: boolean
  readonly choice: ViewWord | undefined
}

/** Which screens the page shows. In full screen Showdown's buttons are out of sight, so the game
 * shows the screen that takes the picks. */
export const viewOf = ({ buttons, full, choice }: Now): ViewWord =>
  buttons !== 'under' || full ? 'both' : (choice ?? 'top')

/** Why there is no view of the top screen where Showdown draws its buttons into the scene. */
export const IN_SCENE_TITLE =
  "Showdown's buttons lie in the picture here. Make the window higher first."

/** What each view's button offers: the other one. */
const OFFERS: Readonly<Record<ViewWord, string>> = { top: 'Both screens', both: 'Top screen' }

/** The parts of the stage that keep the browser's own rule at a press. */
const WITH_FOCUS = 'button, a, #room-pick, #beside, #room-kept'

const PAGE = 'the views in the battle room'
const isFull = () => document.fullscreenElement !== null

export interface RoomViews {
  /** The add-on said where Showdown's buttons stand. */
  readonly heard: (buttons: Buttons) => void
  /** The port is there: the words go from now on. */
  readonly connect: (port: Pick<Port, 'postMessage'>) => void
}

/** Wires the views of a game that has them; `giveKeys` gives the keys to the game. */
export function roomViews(views: GameViews | undefined, giveKeys: () => void): RoomViews {
  if (views === undefined) return { heard: () => undefined, connect: () => undefined }
  const button = element(PAGE, 'room-view', HTMLButtonElement)
  let port: Pick<Port, 'postMessage'> | undefined
  let buttons: Buttons | undefined
  let choice: ViewWord | undefined
  let view: ViewWord = 'both'
  /** Takes the view that stands now; whether it is another one. */
  const turn = (): boolean => {
    const next = viewOf({ buttons, full: isFull(), choice })
    button.hidden = buttons === undefined
    button.disabled = buttons === 'inside'
    button.title = buttons === 'inside' ? IN_SCENE_TITLE : ''
    button.textContent = OFFERS[next]
    if (next === view) return false
    view = next
    views.place.inert = view === 'top'
    views.turned(view)
    if (port) sayWord(port, view)
    return true
  }
  button.addEventListener('click', () => {
    choice = view === 'top' ? 'both' : 'top'
    if (isFull()) void document.exitFullscreen()
    turn()
    if (view === 'both') giveKeys()
  })
  document.addEventListener('fullscreenchange', () => {
    if (turn() && view === 'both') giveKeys()
  })
  element(PAGE, 'stage', HTMLElement).addEventListener('mousedown', (event) => {
    const at = event.target as Element
    if (view === 'top' && at.closest(WITH_FOCUS) === null) event.preventDefault()
  })
  return {
    heard: (next) => {
      buttons = next
      // The add-on may have lost its frame's page since the last word, so it always gets an answer.
      if (!turn() && port) sayWord(port, view)
    },
    connect: (to) => {
      port = to
    },
  }
}
