// Where the screen shows a position's healthbox, HP bar and mon, and where it shows the sky: in a
// single as SCREEN has them, in a double at places of its own (#160). Lines are of the pinned tree's
// own files (U = .cache/rom/expansion, 79dd436).
import { sideOf } from '../src/gen3/stream/format.ts'
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import type { Side } from '../src/script/types.ts'

import { SCREEN } from './rom-shot-probes.ts'
import type { Check, HpBar, Region } from './rom-shot-probes.ts'

interface Point {
  readonly x: number
  readonly y: number
}

/** Whether the stream plays a double. */
export const isDouble = ({ battleType }: Stream) => battleType === 'double'

// A double's healthboxes by their centres (sBattlerHealthboxCoords, U/src/battle_interface.c:848).
const HEALTHBOX_CENTRES: Readonly<Record<BattlerPosition, Point>> = {
  near: { x: 159, y: 76 },
  far: { x: 44, y: 19 },
  nearRight: { x: 171, y: 101 },
  farRight: { x: 32, y: 44 },
}

// A double's mons by the centres of their 64x64 sprites (sBattlerCoords, U/src/battle_anim_mons.c:46).
const MON_CENTRES: Readonly<Record<BattlerPosition, Point>> = {
  near: { x: 32, y: 80 },
  far: { x: 200, y: 40 },
  nearRight: { x: 90, y: 84 },
  farRight: { x: 152, y: 32 },
}

/**
 * The position's healthbox. A double's is drawn on 100x25 pixels from (-31, -14) of its centre, so
 * the four meet and none covers another: measured on a frame of 2715845058 that shows all four.
 */
export function healthboxAt(stream: Stream, position: BattlerPosition): Region {
  if (!isDouble(stream)) return SCREEN.healthbox[sideOf(position)]
  const { x, y } = HEALTHBOX_CENTRES[position]
  return { x: x - 31, y: y - 14, width: 100, height: 25 }
}

/** The position's mon, as its sprite stands. */
export function monAt(stream: Stream, position: BattlerPosition): Region {
  if (!isDouble(stream)) return SCREEN.mon[sideOf(position)]
  const { x, y } = MON_CENTRES[position]
  return { x: x - 32, y: y - 32, width: 64, height: 64 }
}

/**
 * The position's HP bar; a single's scenes read the far one alone. Measured on the same frame as the
 * healthboxes: a double's bars start 16 pixels right of the healthbox's centre near and 8 far, 3
 * below it, and end in the colour of a single's far bar.
 */
export function hpBarAt(stream: Stream, position: BattlerPosition): HpBar {
  if (!isDouble(stream)) return SCREEN.farHpBar
  const { x, y } = HEALTHBOX_CENTRES[position]
  return { ...SCREEN.farHpBar, x: x + (sideOf(position) === 'near' ? 16 : 8), y: y + 3 }
}

/** The sky: in a double the far healthboxes start 9 pixels higher and a mon stands at x 120. */
export function skyOf(stream: Stream): Region {
  return isDouble(stream) ? { x: 0, y: 0, width: 120, height: 5 } : SCREEN.sky
}

/** How far the far left healthbox stands above a single's: its level and bar move up with it. */
export const farRise = (stream: Stream) => SCREEN.farHpBar.y - hpBarAt(stream, 'far').y

/** An HP change on the field: the op, its position, the new HP and the max HP of the mon there. */
export interface HpChange {
  at: number
  position: BattlerPosition
  hp: number
  maxHp: number
}

// The pixels an HP bar fills once it has moved to the new HP, as the engine counts them: the HP
// times the bar's width over the max HP, rounded down, and one pixel for a mon that has HP left
// (CalcBarFilledPixels, U/src/battle_interface.c:2359-2370, and GetScaledHPFraction, :2407-2414).
function barPixels(hp: number, maxHp: number, width: number): number {
  if (hp <= 0) return 0
  return Math.max(1, Math.floor((hp * width) / maxHp))
}

/** The bar the change leaves at its position, on the shot's frame. */
export function barCheck(stream: Stream, shot: string, change: HpChange): Check {
  const bar = hpBarAt(stream, change.position)
  return { probe: 'bar', shot, bar, filled: barPixels(change.hp, change.maxHp, bar.width) }
}

export type Outcome = Extract<Instruction, { op: 'end' }>['outcome']

/** The side that won, by the outcome END names; a tie and an unknown end have no winner. */
export const WINNERS: Readonly<Partial<Record<Outcome, Side>>> = { nearWon: 'near', farWon: 'far' }
