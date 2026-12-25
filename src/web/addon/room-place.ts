// Where the game stands in Showdown's battle room (#247): the frame's place over the room, and the
// place of the game's screens inside it. Pure: the caller measures.
//
// The frame stands on Showdown's scene. Once the battle began, a game of two screens reaches from
// the scene's top to the room's foot, over Showdown's buttons; before that the buttons stay free
// for the lead, and a game of one screen never covers them: on a scene of full width it takes no
// more than the strip between the scene and those buttons. A game of two screens whose page shows
// the top one alone counts as a game of one (room-stand.ts, #257). `Stand` says whether two
// screens reach over the buttons (`over`) or stay on the scene alone, beside each other (`beside`):
// the player's choice, else the window's shape (`standFor`). The frame ends at the window's foot at
// the latest.
//
// The screens always show whole, in their own aspect and as large as the area below the frame's bar
// takes them. Two screens stand in the layout that gives the larger ones, stacked on a tie, so they
// stand beside each other once that area is lower than three quarters of its width. The player's
// chosen layout stands whatever its size.

import type { Buttons, StandChoice } from '../live/room-port'

export interface Size {
  readonly width: number
  readonly height: number
}

/** A rectangle, as `getBoundingClientRect` gives it. */
export interface Box extends Size {
  readonly left: number
  readonly top: number
}

/** A game's screens: how many, and the size of one. */
export interface Screens extends Size {
  readonly count: 1 | 2
}

/** `side` is two screens beside each other; one screen is always `stacked`. */
export type Layout = 'stacked' | 'side'

export type Stand = 'over' | 'beside'

export interface RoomView {
  /** Showdown's scene, or none while the room has none. */
  readonly scene: Box | undefined
  readonly room: Box
  readonly window: Size
  /** The height of the frame's bar, above the screens. */
  readonly bar: number
  /** The battle's log holds a turn. */
  readonly begun: boolean
  readonly screens: Screens
  /** How far a frame of one screen, or of two beside each other, reaches under the scene, where the
   * caller knows better than the rule for a scene of full width. */
  readonly under?: number | undefined
}

export interface Fit {
  readonly layout: Layout
  /** The screens' place in the area, for the game's canvas. */
  readonly picture: Box
}

/** Where two screens stand: as the player chose, else beside each other on the scene in a window
 * wider than 4:3, and over the buttons' place in any other. Where Showdown draws its buttons into
 * the scene they stay over, as the frame stood before there was a choice. */
export function standFor({
  window,
  buttons,
  chosen,
}: {
  readonly window: Size
  readonly buttons: Buttons | undefined
  readonly chosen: StandChoice | undefined
}): Stand {
  if (buttons === 'inside') return 'over'
  if (chosen !== undefined) return chosen === 'side' ? 'beside' : 'over'
  return window.width * 3 > window.height * 4 ? 'beside' : 'over'
}

/** The place of `screens` in `area`, the frame below its bar, centred: in `asked`, else in the
 * layout that gives the larger ones. */
export function fitScreens(area: Size, { count, width, height }: Screens, asked?: Layout): Fit {
  const scale = (columns: number, rows: number) =>
    Math.min(area.width / (columns * width), area.height / (rows * height))
  const stacked = scale(1, count)
  const side = scale(count, 1)
  const layout = asked ?? (side > stacked ? 'side' : 'stacked')
  const size =
    layout === 'side'
      ? { width: count * width * side, height: height * side }
      : { width: width * stacked, height: count * height * stacked }
  const left = (area.width - size.width) / 2
  const top = (area.height - size.height) / 2
  return { layout, picture: { left, top, ...size } }
}

/** The narrowest strip beside the picture that holds the bar's buttons and its lines. */
const BAR_STRIP = 120

/** The place of the one screen `screens` in the frame's whole `area`, and that of the bar: beside
 * the picture, on its right, where that leaves the bar enough, else above it with a height of
 * `bar` (#257). The screen is wider than high, so the area's height is what it lacks. */
export function fitTop(
  area: Size,
  screens: Screens,
  bar: number,
): { readonly bar: 'beside' | 'above'; readonly picture: Box } {
  const width = (area.height * screens.width) / screens.height
  if (area.width - width >= BAR_STRIP) {
    return { bar: 'beside', picture: { left: 0, top: 0, width, height: area.height } }
  }
  const { picture } = fitScreens({ width: area.width, height: area.height - bar }, screens)
  return { bar: 'above', picture }
}

/** A box without a size, or left of or above the window: the room is out of sight. */
const unseen = ({ left, top, width, height }: Box): boolean =>
  width <= 0 || height <= 0 || left + width <= 0 || top + height <= 0

/** The width of Showdown's scene at its own size, which the client scales as a whole. */
export const SCENE_WIDTH = 640
/** How far a frame of one screen reaches under a scene of that width or more. Showdown puts its
 * controls 10 px under the scene. */
const UNDER_SCENE = 8
/** Where our button stands in that scene: right of the turn number, which reaches to about 200, and
 * left of the foe's HP bar, which begins at about 320. */
const BUTTON = { left: 200, top: 10 }

/** The place of the add-on's button over `scene`, and how much it shrinks with it. */
export function buttonPlace({ left, top, width }: Box): {
  left: number
  top: number
  scale: number
} {
  const times = width / SCENE_WIDTH
  return {
    left: left + BUTTON.left * times,
    top: top + BUTTON.top * times,
    scale: Math.min(1, times),
  }
}

/** How much of the frame, from its top, lies above the room: a room of the new client scrolls in
 * itself, and the scene goes under the client's bar. */
export const cutAbove = (frame: Box, room: Box): number => Math.max(0, room.top - frame.top)

/** The frame's foot: the scene's, a little lower for one screen, or the room's once a game of two
 * screens reaches over the buttons. */
function footOf({ room, begun, screens, ...view }: RoomView, scene: Box, stand: Stand): number {
  const strip = scene.width >= SCENE_WIDTH ? UNDER_SCENE : 0
  const one = screens.count === 1
  const under = one ? (view.under ?? strip) : stand === 'beside' ? (view.under ?? 0) : 0
  const sceneFoot = scene.top + scene.height + under
  const reaches = stand === 'over' && begun && screens.count === 2
  return reaches ? Math.max(sceneFoot, room.top + room.height) : sceneFoot
}

/** The frame's rectangle and the layout of the screens in it, or none where the frame hides. */
export function placeRoom(
  view: RoomView,
  stand: Stand = 'over',
): { frame: Box; layout: Layout } | undefined {
  const { scene, window, bar, screens } = view
  if (scene === undefined || unseen(scene)) return undefined
  const { left, top } = scene
  const width = Math.min(scene.width, window.width - left)
  const height = Math.min(footOf(view, scene, stand), window.height) - top
  if (width <= 0 || height <= bar) return undefined
  const { layout } = fitScreens({ width, height: height - bar }, screens)
  return { frame: { left, top, width, height }, layout }
}
