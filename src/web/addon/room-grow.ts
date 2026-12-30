// Whether the frame stands larger now (#268). The page says the player's choice, `larger` or
// `smaller`, and the add-on answers what became of it: `grown`, `grows` where the frame could stand
// larger and does not, or `fixed` where it cannot (../live/room-port.ts). Each answer goes once per
// change. A page that says nothing gets no answer, and its frame stands as before.
//
// The frame grows only where Showdown's buttons stand under the scene and the page has said which
// screens it shows there (room-tell.ts). The new client's column scrolls when its buttons need more
// place than room-game.ts gives them. The frame then goes back to today's size, which leaves all of
// them in sight. It stays there until the player asks for the larger one again or the window
// changes, else the scene would jump between both.
import { type GrowthWord, ROOM_BAR, type SizeWord } from '../live/room-port'
import type { FramePlace } from './room-frame'
import { type Large, largeFrame } from './room-large'
import { placeRoom, type Size } from './room-place'
import { reachOf, screensOf } from './room-stand'
import { awaitsView, type Told } from './room-tell'
import type { RoomSight, ViewParts } from './room-view'

/** What a frame knows of its size. */
export interface Growing {
  /** The page's last word on the size; none from a page that knows no larger frame. */
  size: SizeWord | undefined
  /** The add-on's last answer. */
  growth: GrowthWord | undefined
  /** The window in which the player scrolled the larger frame away. */
  scrolledIn: string | undefined
}

/** What it knows as it opens. */
export const UNGROWN = {
  size: undefined,
  growth: undefined,
  scrolledIn: undefined,
} satisfies Growing

type Held = Told & Growing & { readonly begun: boolean }

/** The page said which size the player wants. */
export function heardSize(held: Growing, size: SizeWord): void {
  held.size = size
  held.scrolledIn = undefined
}

/** Tells a page that just answered: it may have loaded anew. */
export function tellGrowth({ growth, frame }: Growing & Pick<Told, 'frame'>): void {
  if (growth !== undefined) frame.say(growth)
}

/** The larger frame that the room has place for. */
function largeIn(parts: ViewParts, held: Held, sight: RoomSight, today: FramePlace['frame']) {
  const { game, view, begun, stand = 'over' } = held
  if (held.buttons !== 'under') return undefined
  const { scene, room, flush = false } = sight
  const screens = screensOf(game.screens, view)
  const at = { scene, room, flush, window: parts.size(), ratio: parts.ratio() }
  return largeFrame({ ...at, game, screens, stand, begun, today })
}

/** The new client's column is scrolled, so its scene stands higher than the room. */
const isScrolled = ({ scene, room }: RoomSight): boolean => scene.top < room.top - 1

/** Whether the player scrolled the larger frame away in the window of this size. */
function wasScrolled(held: Held, sight: RoomSight, { width, height }: Size): boolean {
  const window = `${String(width)}x${String(height)}`
  if (held.growth === 'grown' && isScrolled(sight)) held.scrolledIn = window
  return held.scrolledIn === window
}

/** Whether the frame could grow once the player scrolls the column back: the scene at the room's
 * top, and today's frame as it stands there. */
function growsAtTop(parts: ViewParts, held: Held, sight: RoomSight): boolean {
  const { room, flush = false } = sight
  const scene = { ...sight.scene, top: room.top }
  const { game, view, begun, stand } = held
  const screens = screensOf(game.screens, view)
  const under = reachOf(screens, { scene, flush }, stand)
  const at = { scene, room, window: parts.size(), bar: ROOM_BAR, screens, begun, under }
  const today = placeRoom(at, stand)?.frame
  return today !== undefined && largeIn(parts, held, { ...sight, scene }, today) !== undefined
}

/** Says what became of the page's choice, once per change. */
function answer(held: Held, growth: GrowthWord): void {
  if (growth === held.growth) return
  held.growth = growth
  held.frame.say(growth)
}

/** The larger frame that a page gets which said a size, and the answer to it; none where the frame
 * stands at `today`. */
function grownIn(
  parts: ViewParts,
  held: Held,
  sight: RoomSight,
  today: FramePlace,
): Large | undefined {
  const large = largeIn(parts, held, sight, today.frame)
  const scrolled = wasScrolled(held, sight, parts.size())
  // A column that stays scrolled at today's size has no place for the larger frame until the player
  // scrolls back, so the answer stays `grows`, and the page keeps its button, where scrolling back
  // would let the frame grow.
  const stillScrolled =
    held.growth === 'grows' && isScrolled(sight) && growsAtTop(parts, held, sight)
  const grown = held.size === 'larger' && !scrolled ? large : undefined
  if (grown !== undefined) answer(held, 'grown')
  else answer(held, large !== undefined || scrolled || stillScrolled ? 'grows' : 'fixed')
  return grown
}

/** The place of a frame in sight, which stands at `today` where it does not grow. The room's column
 * goes with it in the same look (room-wide.ts). */
export function growFrame(
  parts: ViewParts,
  held: Held,
  sight: RoomSight,
  today: FramePlace,
): FramePlace {
  // The page said no size, no button of Showdown's was found yet, or the page still has to say
  // which screens it shows.
  const waits = held.size === undefined || held.buttons === undefined || awaitsView(held)
  const grown = waits ? undefined : grownIn(parts, held, sight, today)
  if (grown === undefined) {
    parts.widen(undefined)
    return today
  }
  parts.widen({ room: held.room, width: grown.frame.width, buttons: grown.buttons })
  return { frame: grown.frame, cut: 0 }
}
