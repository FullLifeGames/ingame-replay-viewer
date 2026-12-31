// The two views of a game with two screens in Showdown's battle room (#257): its top screen alone
// over Showdown's scene, with Showdown's own buttons free under it, or both screens, where the
// player picks in the game. The add-on knows where Showdown's buttons stand, and says so over the
// port (room-port.ts); this module knows the player's choice and the full screen, decides, and
// tells the add-on, which gives the frame its place. Until the add-on said that the buttons stand
// under the scene the page shows both: an older add-on never says it, and lays the frame over them.
//
// Where both screens show, the add-on also decides where they stand, by the player's choice or the
// window's shape, and says which way (room-place.ts). The page lays the screens out to match and
// offers the other way at a second button, which stays away until the add-on said a word of it. The
// browser keeps both choices for the next battle (room-memory.ts).
//
// In the top screen's view the game takes no key and no tap, since a pick there would lie on the
// screen that does not show: its place in the page is `inert`. A press on the picture leaves the
// focus where it was, such as in Showdown's chat.
import type { Port } from '../addon/port-store.ts'
import type { Layout, Stand } from '../addon/room-place.ts'
import { element } from '../practice/elements.ts'
import { isFullScreen, leaveFullScreen } from './room-full.ts'
import { type ViewChoice, viewMemory } from './room-memory.ts'
import { type Buttons, isStand, sayWord, type StandChoice, type ViewWord } from './room-port.ts'

/** What a game with two views gives the page. */
export interface GameViews {
  /** The game's place in the page, which takes its keys and taps. */
  readonly place: HTMLElement
  /** The page shows `view` from now on, and both screens in `layout`; in none, as the frame's
   * shape has them. */
  turned(view: ViewWord, layout: Layout | undefined): void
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
  "Showdown's buttons lie in the picture here. Make the window higher, or pick a layout with controls below in Showdown's Battle options."

/** What each view's button offers: the other one. */
const OFFERS: Readonly<Record<ViewWord, string>> = { top: 'Both screens', both: 'Top screen' }

/** What the button of the stand offers where both screens stand so: the other way. */
const OTHER_STAND: Readonly<
  Record<Stand, { readonly text: string; readonly choice: StandChoice }>
> = {
  beside: { text: 'Stacked', choice: 'stacked' },
  over: { text: 'Side by side', choice: 'side' },
}

/** The parts of the stage that keep the browser's own rule at a press. */
const WITH_FOCUS = 'button, a, #room-pick, #beside, #room-kept'

const PAGE = 'the views in the battle room'

export interface RoomViews {
  /** The add-on said where Showdown's buttons stand, or where both screens do. */
  readonly heard: (word: Buttons | Stand) => void
  /** The port is there: the words go from now on. */
  readonly connect: (port: Pick<Port, 'postMessage'>) => void
}

interface Heard {
  buttons: Buttons | undefined
  /** Where the add-on put both screens; none from an older one, which knows no choice. */
  stand: Stand | undefined
}

/** Where both screens stand with a button to change it; none where there is no such choice. */
const standNow = ({ buttons, stand }: Heard, view: ViewWord): Stand | undefined =>
  view === 'both' && buttons === 'under' && !isFullScreen() ? stand : undefined

/** The layout of the two screens that goes with that stand: beside each other on the scene, or
 * stacked by the player's choice. Every other stand leaves it to the frame's shape. */
function layoutNow(heard: Heard, view: ViewWord, { stand }: ViewChoice): Layout | undefined {
  const now = standNow(heard, view)
  if (now === 'beside') return 'side'
  return now === 'over' && stand === 'stacked' ? 'stacked' : undefined
}

/** The two buttons of the bar as `view` and the add-on's words have them. */
function show(
  buttons: Readonly<Record<'view' | 'stand', HTMLButtonElement>>,
  heard: Heard,
  view: ViewWord,
): void {
  const { view: button, stand } = buttons
  button.hidden = heard.buttons === undefined
  button.disabled = heard.buttons === 'inside'
  button.title = heard.buttons === 'inside' ? IN_SCENE_TITLE : ''
  button.textContent = OFFERS[view]
  const now = standNow(heard, view)
  stand.hidden = now === undefined
  if (now) stand.textContent = OTHER_STAND[now].text
}

interface Parts {
  readonly views: GameViews
  readonly giveKeys: () => void
  readonly buttons: Readonly<Record<'view' | 'stand', HTMLButtonElement>>
}

/** The page's state of its views, and what changes it. */
function viewState({ views, buttons }: Parts) {
  const memory = viewMemory(() => localStorage)
  let choice = memory.read()
  const heard: Heard = { buttons: undefined, stand: undefined }
  let port: Pick<Port, 'postMessage'> | undefined
  let view: ViewWord = 'both'
  let layout: Layout | undefined
  /** Says what shows; `answers` is the add-on's word on the buttons that asked for it. */
  const say = (answers?: Buttons) => {
    if (!port || heard.buttons === undefined) return
    if (answers !== undefined) sayWord(port, answers)
    sayWord(port, view)
    sayWord(port, choice.stand ?? 'auto')
  }
  /** Takes what stands now; whether it is another view, which the add-on then heard. */
  const turn = (answers?: Buttons): boolean => {
    const next = viewOf({ buttons: heard.buttons, full: isFullScreen(), choice: choice.view })
    const nextLayout = layoutNow(heard, next, choice)
    show(buttons, heard, next)
    const turned = next !== view
    if (!turned && nextLayout === layout) return false
    ;[view, layout] = [next, nextLayout]
    views.place.inert = view === 'top'
    views.turned(view, layout)
    if (turned) say(answers)
    return turned
  }
  return {
    heard,
    say,
    turn,
    view: () => view,
    /** Keeps the player's choice, and takes it. */
    choose: (made: ViewChoice) => {
      choice = { ...choice, ...made }
      memory.write(made)
    },
    connect: (to: Pick<Port, 'postMessage'>) => {
      port = to
    },
  }
}

/** Wires the two buttons, the full screen and the presses on the stage. */
function wire({ giveKeys, buttons }: Parts, state: ReturnType<typeof viewState>): void {
  buttons.view.addEventListener('click', () => {
    state.choose({ view: state.view() === 'top' ? 'both' : 'top' })
    leaveFullScreen()
    state.turn()
    if (state.view() === 'both') giveKeys()
  })
  buttons.stand.addEventListener('click', () => {
    const { stand } = state.heard
    if (stand === undefined) return
    state.choose({ stand: OTHER_STAND[stand].choice })
    state.say()
    giveKeys()
  })
  document.addEventListener('fullscreenchange', () => {
    if (state.turn() && state.view() === 'both') giveKeys()
  })
  element(PAGE, 'stage', HTMLElement).addEventListener('mousedown', (event) => {
    const at = event.target as Element
    if (state.view() === 'top' && at.closest(WITH_FOCUS) === null) event.preventDefault()
  })
}

/** Wires the views of a game that has them; `giveKeys` gives the keys to the game. */
export function roomViews(views: GameViews | undefined, giveKeys: () => void): RoomViews {
  if (views === undefined) return { heard: () => undefined, connect: () => undefined }
  const buttons = {
    view: element(PAGE, 'room-view', HTMLButtonElement),
    stand: element(PAGE, 'room-stand', HTMLButtonElement),
  }
  const parts = { views, giveKeys, buttons }
  const state = viewState(parts)
  wire(parts, state)
  return {
    heard: (word) => {
      if (isStand(word)) {
        state.heard.stand = word
        state.turn()
        return
      }
      state.heard.buttons = word
      // The add-on may have lost its frame's page since the last word, so it always gets an answer.
      if (!state.turn(word)) state.say(word)
    },
    connect: state.connect,
  }
}
