// The stream model to the bytes of the replay slot's stream (plan §2): the header, the trainer and
// party tables, then the instructions. A value the format cannot carry is a Gen3Error, never cut,
// and so is a stream that breaks the order rules (order.ts).
import type { Side } from '../../script/types'
import { Gen3Error } from '../errors'
import { encodeText, EOS } from '../text/charset'
import { chooseBytes } from './choose'
import { fieldBytes } from './fields'
import {
  BACKGROUND,
  BATTLE_TYPE,
  DEFAULT_BACKGROUND,
  MON,
  MON_OFFSET,
  OP,
  PRINT_SIZE,
  monOffset,
  SIDE,
  STREAM,
  STREAM_FLAG,
  STREAM_OFFSET,
  TRAINER,
  TRAINER_OFFSET,
  trainerOffset,
} from './format'
import {
  LAYOUT,
  MON_FIELDS,
  TRAINER_FIELDS,
  type Fields,
  type FixedOp,
  type Instruction,
  type Party,
  type Stream,
} from './instructions'
import { checkEnding, checkLiveBattleType } from './live'
import { checkOrder } from './order'
import { checkTeams } from './teams'

const SIDES = Object.keys(SIDE) as Side[]

export function encodeStream(stream: Stream): Uint8Array {
  checkLiveBattleType(stream)
  checkEnding(stream)
  checkTeams(stream)
  checkOrder(stream)
  const body = stream.instructions.flatMap(encodeInstruction)
  const bytes = new Uint8Array(STREAM.tablesEnd + body.length)
  bytes.set(headerBytes(stream, body.length), 0)
  for (const side of SIDES) {
    const trainer = recordBytes(TRAINER_FIELDS, TRAINER_OFFSET, TRAINER.size, stream.trainers[side])
    bytes.set(trainer, trainerOffset(side))
    bytes.set(partyBytes(side, stream.parties[side]), monOffset(side, 0))
  }
  bytes.set(body, STREAM.tablesEnd)
  return bytes
}

/** One instruction: its op, its size and its operands. */
export function encodeInstruction(instruction: Instruction): number[] {
  return [OP[instruction.op], ...sized(operandsOf(instruction))]
}

const sized = (operands: readonly number[]) => [operands.length, ...operands]

function operandsOf(instruction: Instruction): number[] {
  if (instruction.op === 'print') return printBytes(instruction.text)
  return instruction.op === 'choose' ? chooseBytes(instruction) : operandBytes(instruction)
}

/** The flags byte: a bit for each STREAM_FLAG that the stream sets. */
const flagsOf = ({ live, hpNumbers }: Stream): number =>
  (live === true ? STREAM_FLAG.live : 0) | (hpNumbers === true ? STREAM_FLAG.hpNumbers : 0)

function headerBytes(stream: Stream, instructionsLength: number): Uint8Array {
  const header = new Uint8Array(STREAM.headerSize)
  const view = new DataView(header.buffer)
  view.setUint16(STREAM_OFFSET.version, STREAM.version, true)
  view.setUint16(STREAM_OFFSET.headerSize, STREAM.headerSize, true)
  view.setUint8(STREAM_OFFSET.trainerSize, TRAINER.size)
  view.setUint8(STREAM_OFFSET.monSize, MON.size)
  view.setUint8(STREAM_OFFSET.battleType, BATTLE_TYPE[stream.battleType])
  view.setUint8(STREAM_OFFSET.flags, flagsOf(stream))
  view.setUint32(STREAM_OFFSET.instructionsOffset, STREAM.tablesEnd, true)
  view.setUint32(STREAM_OFFSET.instructionsLength, instructionsLength, true)
  const background = stream.background ?? DEFAULT_BACKGROUND
  header.set(fieldBytes({ enum: BACKGROUND }, background, 'background'), STREAM_OFFSET.background)
  return header
}

function partyBytes(side: Side, party: Party): Uint8Array {
  if (party.length !== STREAM.partySize) {
    throw new Gen3Error(`the ${side} party has ${String(party.length)} slots, not 6`)
  }
  const bytes = new Uint8Array(STREAM.partySize * MON.size)
  party.forEach((mon, slot) => {
    if (mon !== null) {
      bytes.set(recordBytes(MON_FIELDS, MON_OFFSET, MON.size, mon), slot * MON.size)
    }
  })
  return bytes
}

function recordBytes<T extends object>(
  fields: Fields<T>,
  offsets: Readonly<Record<keyof T & string, number>>,
  size: number,
  record: T,
): Uint8Array {
  const bytes = new Uint8Array(size)
  for (const [name, kind] of fields) bytes.set(fieldBytes(kind, record[name], name), offsets[name])
  return bytes
}

function operandBytes(instruction: Extract<Instruction, { op: FixedOp }>): number[] {
  const fields: Fields<Readonly<Record<string, unknown>>> = LAYOUT[instruction.op]
  const values = instruction as Readonly<Record<string, unknown>>
  return fields.flatMap(([name, kind]) =>
    fieldBytes(kind, values[name], `${instruction.op} ${name}`),
  )
}

function printBytes(text: string): number[] {
  const bytes = [...encodeText(text), EOS]
  if (bytes.length < PRINT_SIZE.min || bytes.length > PRINT_SIZE.max) {
    const range = `${String(PRINT_SIZE.min)} to ${String(PRINT_SIZE.max)}`
    throw new Gen3Error(`PRINT takes ${range} bytes, "${text}" has ${String(bytes.length)}`)
  }
  return bytes
}
