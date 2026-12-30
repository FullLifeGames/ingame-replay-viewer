// The larger frame in Showdown's battle room (#268): the battle's column grows, the chat begins
// further right and Showdown's buttons further down (room-wide.ts). This module says how large the
// frame gets and whether it can grow at all. Pure: the caller measures.
//
// The room gives the frame its width less the chat's, and its height less that of Showdown's
// buttons, unless both screens reach over those as they do today. In it the game stands as large as
// it can at a whole number of the screen's pixels to each of its own, if that is at least three
// quarters of the largest picture and no smaller than today's. Else it takes the largest picture.
// The bar stands above it, or beside one screen where that gives the larger picture. The frame hugs
// the picture, and the page in it finds the same place again (`fitGrown`, room-fit.ts).
import { fitPicture } from '../live/emerald-picture'
import { barFor } from '../live/room-narrow'
import { type Fitting, fittings, largest, wholeTimes } from './room-fit'
import type { RoomGame } from './room-game'
import {
  BAR_STRIP,
  type Box,
  fitScreens,
  fitTop,
  type Layout,
  SCENE_WIDTH,
  type Screens,
  type Size,
  type Stand,
} from './room-place'

/** What the chat keeps: its width in the narrowest window where both clients show it beside the
 * battle. */
export const CHAT = 316
/** The free strip between the frame and Showdown's buttons, as in the clients' own layout. */
const GAP = 3
/** The frame's border on both sides (room-css.ts). */
const BORDERS = 4
/** The least gain that a move of the chat and the buttons is worth. */
const GAIN = 1.05

export interface Ground {
  readonly scene: Box
  readonly room: Box
  readonly window: Size
  /** The chat with the controls begins right under the scene. */
  readonly flush: boolean
  /** The screen's pixels to each CSS pixel. */
  readonly ratio: number
  readonly game: RoomGame
  /** The screens that the page shows (`screensOf`, room-stand.ts). */
  readonly screens: Screens
  /** Where both screens stand. */
  readonly stand: Stand
  readonly begun: boolean
  /** The frame as it stands today (room-place.ts). */
  readonly today: Box
}

export interface Large {
  readonly frame: Box
  /** Where Showdown's buttons begin, under the room's top; none where the frame covers them. */
  readonly buttons: number | undefined
}

/** The page of a frame, inside its border. */
const pageOf = ({ width, height }: Size): Size => ({
  width: width - BORDERS,
  height: height - BORDERS,
})

/** Both screens reach over the buttons, to the room's foot. */
const covers = ({ screens, stand, begun }: Ground): boolean =>
  screens.count === 2 && stand === 'over' && begun

/** The layout of both screens. Over the buttons they stand stacked: the player chose that, or the
 * window is no wider than 4:3, where that gives the larger ones. */
const askedOf = ({ stand }: Pick<Ground, 'stand'>): Layout =>
  stand === 'beside' ? 'side' : 'stacked'

/** The width of the picture that the page draws in today's frame. */
function widthToday({ game, screens, ratio, today, stand }: Ground): number {
  const area = pageOf(today)
  const bar = barFor(area.width)
  if (game.screens.count === 1) return fitPicture(area, ratio, bar).picture.width
  if (screens.count === 1) return fitTop(area, screens, bar).picture.width
  const stage = { width: area.width, height: area.height - bar }
  return fitScreens(stage, screens, askedOf({ stand })).picture.width
}

/** Whether the room stands as the frame can grow in it: the scene at its own size in the room's
 * corner, the chat beside it, and both screens where they belong for the battle. */
function canGrow(ground: Ground): boolean {
  const { scene, room, flush, screens, stand, begun } = ground
  const settled = screens.count === 1 || stand === 'beside' || begun
  const corner = Math.abs(scene.top - room.top) <= 1 && Math.abs(scene.left - room.left) <= 1
  return settled && !flush && corner && scene.width >= SCENE_WIDTH
}

/** The largest frame that leaves the chat and Showdown's buttons their place. */
function mostOf(ground: Ground): Size {
  const { scene, room, window, game } = ground
  const foot = Math.min(room.top + room.height, window.height)
  const under = covers(ground) ? 0 : GAP + game.controls
  return {
    width: Math.floor(room.left + room.width - scene.left - CHAT),
    height: Math.floor(foot - scene.top - under),
  }
}

type Sized = Pick<Fitting, 'bar' | 'unit' | 'scale'>

/** The picture for a frame of at most `most`. */
function pictureIn(most: Size, ground: Ground, before: number): Sized {
  const { screens, ratio } = ground
  const area = pageOf(most)
  const around = { bar: barFor(area.width), asked: askedOf(ground) }
  const [first, ...more] = fittings(area, screens, around)
  const any = largest([first, ...more])
  const crisp = (one: Sized) => ({ ...one, scale: wholeTimes(one.scale, ratio) / ratio })
  const whole = largest([crisp(first), ...more.map(crisp)])
  const enough = whole.scale * 4 >= any.scale * 3 && whole.unit.width * whole.scale >= before
  return enough ? whole : any
}

/** The picture's width in the frame, and its height, both in whole CSS pixels but for a width that
 * the frame rounds up anyway. Beside the bar the page reckons the width from the height that it
 * gets, and the frame's width holds that and the bar's strip: so the width follows the rounded
 * height, which the room's width may hold lower. */
function hugged({ bar, unit, scale }: Sized, most: Size): Size {
  const height = Math.ceil(unit.height * scale)
  if (bar === 'above') return { width: Math.ceil(unit.width * scale), height }
  const room = most.width - BORDERS - BAR_STRIP
  const held = Math.min(height, Math.floor((room * unit.height) / unit.width))
  return { width: Math.ceil((held * unit.width) / unit.height), height: held }
}

/** The larger frame and the place of Showdown's buttons under it; none where the frame stays as it
 * stands today. */
export function largeFrame(ground: Ground): Large | undefined {
  if (!canGrow(ground)) return undefined
  const { scene } = ground
  const most = mostOf(ground)
  if (most.width < scene.width) return undefined
  const before = widthToday(ground)
  const chosen = pictureIn(most, ground, before)
  const { bar, unit, scale } = chosen
  if (unit.width * scale < before * GAIN) return undefined
  const picture = hugged(chosen, most)
  const strip = bar === 'beside' ? BAR_STRIP : 0
  // No narrower than the scene, which Showdown would show beside it.
  const width = Math.max(scene.width, picture.width + strip + BORDERS)
  const above = bar === 'above' ? barFor(width - BORDERS) : 0
  const hugs = picture.height + above + BORDERS
  const height = covers(ground) ? most.height : hugs
  const frame = { left: scene.left, top: scene.top, width, height }
  return { frame, buttons: covers(ground) ? undefined : height + GAP }
}
