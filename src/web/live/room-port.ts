// What the add-on and our live page say to each other in Showdown's battle room (#247), for each
// game. The page stands in a frame at ROOM_QUERY. When the frame has loaded, the add-on hands it
// one end of a `MessageChannel`, to our origin alone; the page takes the first port, from its own
// parent window alone. Over that port runs the tab's store (`src/web/addon/port-store.ts`), and
// beside it the few words of this module, in a shape that the store leaves out.
//
// The add-on says `shown` when the frame comes into sight and `hidden` when it goes, and `focus`
// when the game shall take the keys. It says `ended` once the battle has its win or tie, for a page
// that has not joined it (#260). The page says `back` when the player presses "Back to
// Showdown's view", and `close` when the player presses "Close the game", which stands there once
// the game played the battle to its end or stopped, or catches up with a battle that is over. From
// the port's arrival on it says `waiting` while it has nothing for the player to do or read, and
// `show` once it has (room-waits.ts). For a game of two screens (#257) the add-on says where
// Showdown's own buttons stand, `under` the scene or `inside` it, and the page says which screens
// it shows, `top` or `both` (room-views.ts). Before an answer to that, the page says the add-on's
// own word again, which tells the answer from a press of the player's (#270). It says too where the
// player wants both to stand, `side` by side or `stacked`, or `auto` for no choice, and the add-on
// answers with where they stand: `beside` each other on the scene, or `over` the buttons' place. An
// add-on that never says it knows nothing of the choice. For both games (#268) the page says the
// size that the player wants, `larger` or `smaller`, and the add-on answers what became of it: the
// frame has `grown`, it `grows` at a `larger`, or it stays `fixed`. An add-on that never answers
// knows no larger frame.
// Each end calls `hearWords` before the store's `connect`, which starts the port, and leaves out a
// word that its build does not know.
import { isRecord } from '../../live/relay.ts'
import type { Port } from '../addon/port-store'

/** The query of the live page in the battle room. */
export const ROOM_QUERY = 'in=showdown'

/** The height of the bar that the page shows above the game there, in CSS pixels. */
export const ROOM_BAR = 44

/** The way back to Showdown's view, on the page's button and under the add-on's sentence in the
 * frame's place. */
export const SHOWDOWNS_VIEW = "Back to Showdown's view"

/** How long each end waits for the other before it says so to the player. */
export const PORT_MS = 10_000

/** Where Showdown's own buttons stand: under the scene, or drawn into it. */
const BUTTONS = ['under', 'inside'] as const

export type Buttons = (typeof BUTTONS)[number]

/** Which screens the page shows: the top one alone, or both. */
const VIEW_WORDS = ['top', 'both'] as const

export type ViewWord = (typeof VIEW_WORDS)[number]

/** Where the player wants both screens: side by side, stacked, or as the window has it. */
const STAND_WORDS = ['side', 'stacked', 'auto'] as const

export type StandWord = (typeof STAND_WORDS)[number]

export type StandChoice = Exclude<StandWord, 'auto'>

/** Where both screens stand: beside each other on the scene, or over the buttons' place too. */
const STANDS = ['beside', 'over'] as const

/** The size that the player wants: larger than Showdown's own picture where the room has the place,
 * or as large as that. */
const SIZE_WORDS = ['larger', 'smaller'] as const

export type SizeWord = (typeof SIZE_WORDS)[number]

/** What became of it: the frame stands larger now, it could, or the room has no place for it. */
const GROWTH = ['grown', 'grows', 'fixed'] as const

export type GrowthWord = (typeof GROWTH)[number]

/** Whether `word` is one of `words`, for the type. */
const among =
  <Word extends string>(words: readonly Word[]) =>
  (word: string): word is Word =>
    words.some((each) => each === word)

export const isButtons = among(BUTTONS)
export const isView = among(VIEW_WORDS)
export const isStandWord = among(STAND_WORDS)
export const isStand = among(STANDS)
export const isSizeWord = among(SIZE_WORDS)
export const isGrowth = among(GROWTH)

/** What the add-on says to the page. */
export const TO_PAGE = [
  'shown',
  'hidden',
  'focus',
  'ended',
  ...BUTTONS,
  ...STANDS,
  ...GROWTH,
] as const

export type ToPage = (typeof TO_PAGE)[number]

/** What the page says to the add-on. */
export const TO_SHOWDOWN = [
  'back',
  'close',
  'waiting',
  'show',
  ...BUTTONS,
  ...VIEW_WORDS,
  ...STAND_WORDS,
  ...SIZE_WORDS,
] as const

type RoomWord = ToPage | (typeof TO_SHOWDOWN)[number]

/** The message that carries the port. */
const PORT_WORD = 'irv-room-port'

/** A message to a window, as far as this module reads it. */
interface PortEvent {
  readonly source: unknown
  readonly data: unknown
  readonly ports: readonly Port[]
}

/** The parts of the page's window that this module touches, without the DOM's types. */
export interface PageFrame {
  readonly parent: unknown
  readonly location: { readonly search: string }
  addEventListener(type: 'message', listener: (event: PortEvent) => void): void
  removeEventListener(type: 'message', listener: (event: PortEvent) => void): void
}

/** The frame's window, as the add-on sees it, for a port of the browser's own type. */
interface FrameWindow<Handed> {
  postMessage(message: unknown, targetOrigin: string, transfer: Handed[]): void
}

/** Whether our page stands in a battle room: in a frame, at the room's address. */
export function isRoomFrame(win: PageFrame): boolean {
  const [name = '', value] = ROOM_QUERY.split('=')
  return win.parent !== win && new URLSearchParams(win.location.search).get(name) === value
}

/** Hands `port` to our live page at the address `page`, in the frame's window. */
export function handPort<Handed>(frame: FrameWindow<Handed>, page: string, port: Handed): void {
  frame.postMessage(PORT_WORD, new URL(page).origin, [port])
}

/** Calls `take` with the first port that the page's parent hands it, once. */
export function takePort(win: PageFrame, take: (port: Port) => void): void {
  const listener = ({ source, data, ports }: PortEvent) => {
    const [port] = ports
    if (source !== win.parent || data !== PORT_WORD || port === undefined) return
    win.removeEventListener('message', listener)
    take(port)
  }
  win.addEventListener('message', listener)
}

/** Says `word` to the other end. */
export function sayWord(port: Pick<Port, 'postMessage'>, word: RoomWord): void {
  port.postMessage({ room: word })
}

/** Calls `heard` with each of `words` that the other end says. */
export function hearWords<Word extends RoomWord>(
  port: Port,
  words: readonly Word[],
  heard: (word: Word) => void,
): void {
  port.addEventListener('message', ({ data }) => {
    const word = isRecord(data) ? words.find((each) => each === data.room) : undefined
    if (word !== undefined) heard(word)
  })
}
