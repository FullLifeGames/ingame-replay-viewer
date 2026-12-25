// CHOOSE for the specs of its codec: a turn's menu with a change, and streams whose operand bytes the
// encoder never checked.
import { chooseBytes } from './choose'
import { encodeInstruction, encodeStream } from './encode'
import { OP, STREAM, STREAM_OFFSET } from './format'
import type { Instruction } from './instructions'
import { CHOOSE_TURN, streamWithLeads } from './testing'

export type Choose = Extract<Instruction, { op: 'choose' }>

const END: Instruction = { op: 'end', outcome: 'tie' }

/** A turn CHOOSE with `change` applied to a copy of CHOOSE_TURN. */
export const turnWith = (change: Partial<Choose>): Choose => ({
  ...(CHOOSE_TURN as Choose),
  ...change,
})

/**
 * A stream with the leads, one CHOOSE of these operand bytes and END, written byte by byte so
 * that the encoder checks nothing: what the decoder reads.
 */
export function chooseStream(operands: readonly number[]): Uint8Array {
  const tables = encodeStream(streamWithLeads([END]))
  const end = tables.length - encodeInstruction(END).length
  const bytes = new Uint8Array([
    ...tables.subarray(0, end),
    ...[OP.choose, operands.length, ...operands],
    ...tables.subarray(end),
  ])
  const length = bytes.length - STREAM.tablesEnd
  new DataView(bytes.buffer).setUint32(STREAM_OFFSET.instructionsLength, length, true)
  return bytes
}

/** CHOOSE_TURN's operand bytes with `values` written from `at`, and each of `more` likewise. */
export function patchedTurn(
  at: number,
  values: readonly number[],
  ...more: readonly (readonly [at: number, values: readonly number[]])[]
): Uint8Array {
  const operands = chooseBytes(CHOOSE_TURN as Choose)
  for (const [from, bytes] of [[at, values] as const, ...more]) {
    operands.splice(from, bytes.length, ...bytes)
  }
  return chooseStream(operands)
}
