// The jump to a turn (#217): a stream that opens at the start of a turn, from the bytes of the whole
// replay's stream alone. The instructions before the turn give way to a catch-up, which sets the
// battle's state out of sight; the trainers, the parties and every instruction from TURN on stay as
// they are.
import { Gen3Error } from '../errors'
import { decodeStream } from '../stream/decode'
import { encodeStream } from '../stream/encode'
import type { Instruction, Stream } from '../stream/instructions'
import { catchUp } from './catch-up'
import { readState } from './state'
import { aheadIn } from './visits'

const lastTurnOf = (instructions: readonly Instruction[]): number =>
  instructions.findLast((instruction) => instruction.op === 'turn')?.number ?? 0

/** The last turn of a replay's stream; 0 for a battle that ends before its first turn. */
export const turnsOf = (bytes: Uint8Array): number => lastTurnOf(decodeStream(bytes).instructions)

/** A stream that opens at the start of a turn, as a model. */
interface Opened {
  readonly stream: Stream
  /** The instructions of the catch-up: once this many have played, the turn starts. */
  readonly opening: number
}

/** `stream` opened at the start of `turn`, one of its TURNs. */
export function openAt(stream: Stream, turn: number): Opened {
  const { instructions } = stream
  const at = instructions.findIndex((one) => one.op === 'turn' && one.number === turn)
  if (at === -1) {
    const last = String(lastTurnOf(instructions))
    throw new Gen3Error(`the stream has no turn ${String(turn)}; its last turn is ${last}`)
  }
  const rest = instructions.slice(at)
  const opening = catchUp(readState(stream, at), aheadIn(rest))
  return {
    stream: { ...stream, instructions: [...opening, ...rest] },
    opening: opening.length,
  }
}

/** The bytes of a stream that opens at the start of `turn`, 1 to `turnsOf(bytes)`. */
export function streamFromTurn(
  bytes: Uint8Array,
  turn: number,
): { readonly bytes: Uint8Array; readonly opening: number } {
  const { stream, opening } = openAt(decodeStream(bytes), turn)
  return { bytes: encodeStream(stream), opening }
}
