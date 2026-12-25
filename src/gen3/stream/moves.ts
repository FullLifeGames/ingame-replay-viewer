// The four move places that CHOOSE and SET hold, four bytes each: a move and its PP. The ROM's
// validator checks them as here.
import { Gen3Error } from '../errors'
import counts from '../tables/counts.json'
import { fieldBytes, type Kind, readField } from './fields'
import { CHOOSE, CHOOSE_MOVE_OFFSET } from './format'
import { below } from './instructions'

/** A move place: a move of the expansion and its PP, or move 0 (MOVE_NONE) with none. */
export interface MovePlace {
  readonly move: number
  readonly pp: number
  readonly maxPp: number
}

/** The bytes of the four places. */
export const MOVES_SIZE = CHOOSE.moveCount * CHOOSE.moveSize

const FIELDS: readonly (readonly [name: keyof MovePlace, kind: Kind, at: number])[] = [
  ['move', below(counts.MOVES_COUNT_ALL), CHOOSE_MOVE_OFFSET.move],
  ['pp', 'u8', CHOOSE_MOVE_OFFSET.pp],
  ['maxPp', 'u8', CHOOSE_MOVE_OFFSET.maxPp],
]

/** A place's field in a refusal: `set move 2` for the second move, `set move 2 pp`. */
const labelOf = (op: string, place: number, name?: string) =>
  `${op} move ${String(place + 1)}${name === undefined || name === 'move' ? '' : ` ${name}`}`

export function movesBytes(moves: readonly MovePlace[], op: string): Uint8Array {
  if (moves.length !== CHOOSE.moveCount) {
    const count = String(moves.length)
    throw new Gen3Error(`${op} has ${count} move places, not ${String(CHOOSE.moveCount)}`)
  }
  const bytes = new Uint8Array(MOVES_SIZE)
  moves.forEach((place, at) => {
    for (const [name, kind, offset] of FIELDS) {
      const field = fieldBytes(kind, place[name], labelOf(op, at, name))
      bytes.set(field, at * CHOOSE.moveSize + offset)
    }
  })
  checkMoves(moves, op)
  return bytes
}

export function readMoves(bytes: Uint8Array, op: string): readonly MovePlace[] {
  const moves = Array.from({ length: CHOOSE.moveCount }, (_, at) => {
    const place: Record<string, unknown> = {}
    for (const [name, kind, offset] of FIELDS) {
      const from = at * CHOOSE.moveSize + offset
      place[name] = readField(kind, bytes, from, labelOf(op, at, name))
    }
    return place as unknown as MovePlace
  })
  checkMoves(moves, op)
  return moves
}

// What the field ranges leave to check: the PP, and the empty places, which end the list.
function checkMoves(moves: readonly MovePlace[], op: string): void {
  moves.forEach(({ move, pp, maxPp }, at) => {
    const label = labelOf(op, at)
    if (pp > maxPp) throw new Gen3Error(`${label} has ${String(pp)} PP, above its ${String(maxPp)}`)
    if (move === 0 && maxPp !== 0) throw new Gen3Error(`${label} is empty and has PP`)
    if (move !== 0 && moves[at - 1]?.move === 0) {
      throw new Gen3Error(`${label} follows an empty place`)
    }
  })
}
