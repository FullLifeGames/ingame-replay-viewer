// SET (#258), both ways: the five stats and the four moves of a party slot, which the party list's
// summary and the menus of the game show. A live battle's request holds them for the player's own.
import type { Side } from '../../script/types'
import { fieldBytes, readField } from './fields'
import { OP_SIZE, SET_OFFSET, SIDE } from './format'
import { type MovePlace, movesBytes, readMoves } from './moves'

/** The stats beside HP, in the order of their bytes. */
const STATS = ['atk', 'def', 'spe', 'spa', 'spd'] as const

export type SetStats = Readonly<Record<(typeof STATS)[number], number>>

export interface SetOperands {
  readonly side: Side
  readonly slot: number
  readonly stats: SetStats
  /** Four places: the moves first, then the empty ones. */
  readonly moves: readonly MovePlace[]
}

const statAt = (at: number) => SET_OFFSET.stats + 2 * at

export function setBytes({ side, slot, stats, moves }: SetOperands): number[] {
  const bytes = new Uint8Array(OP_SIZE.set)
  bytes.set(fieldBytes({ enum: SIDE }, side, 'set side'), SET_OFFSET.side)
  bytes.set(fieldBytes('slot', slot, 'set slot'), SET_OFFSET.slot)
  STATS.forEach((stat, at) => {
    bytes.set(fieldBytes('u16', stats[stat], `set ${stat}`), statAt(at))
  })
  bytes.set(movesBytes(moves, 'set'), SET_OFFSET.moves)
  return [...bytes]
}

/** SET's operands, whose size the caller has checked. */
export function readSet(operands: Uint8Array): SetOperands {
  const side = readField({ enum: SIDE }, operands, SET_OFFSET.side, 'set side') as Side
  const slot = readField('slot', operands, SET_OFFSET.slot, 'set slot') as number
  const stats = Object.fromEntries(
    STATS.map((stat, at) => [stat, readField('u16', operands, statAt(at), `set ${stat}`)]),
  ) as SetStats
  return { side, slot, stats, moves: readMoves(operands.subarray(SET_OFFSET.moves), 'set') }
}
