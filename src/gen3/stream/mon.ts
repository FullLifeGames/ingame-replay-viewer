// A Pokémon's record of 24 bytes and MON (#258), both ways. A party table holds one record a slot,
// and MON holds the same record behind the side and the slot it fills, so a live battle's page can
// hand the game a foe once Showdown shows it. The ROM's IsMon checks a record the same way.
import type { Side } from '../../script/types'
import { fieldBytes, readField, readRecord, recordBytes } from './fields'
import { MON, MON_OFFSET, MON_OP_OFFSET, OP_SIZE, SIDE } from './format'
import { MON_FIELDS, type StreamMon } from './instructions'

export interface MonOperands {
  readonly side: Side
  readonly slot: number
  readonly mon: StreamMon
}

export function monRecord(mon: StreamMon): Uint8Array {
  const bytes = recordBytes(MON_FIELDS, MON_OFFSET, MON.size, mon)
  const { gigantamax = false } = mon
  bytes.set(fieldBytes('bool', gigantamax, 'gigantamax'), MON_OFFSET.gigantamax)
  return bytes
}

export function readMonRecord(record: Uint8Array, label: string): StreamMon {
  const mon = readRecord<StreamMon>(MON_FIELDS, MON_OFFSET, record, { label })
  const gigantamax = readField('bool', record, MON_OFFSET.gigantamax, `${label} gigantamax`)
  return gigantamax === true ? { ...mon, gigantamax } : mon
}

export function monBytes({ side, slot, mon }: MonOperands): number[] {
  const bytes = new Uint8Array(OP_SIZE.mon)
  bytes.set(fieldBytes({ enum: SIDE }, side, 'mon side'), MON_OP_OFFSET.side)
  bytes.set(fieldBytes('slot', slot, 'mon slot'), MON_OP_OFFSET.slot)
  bytes.set(monRecord(mon), MON_OP_OFFSET.mon)
  return [...bytes]
}

/** MON's operands, whose size the caller has checked. */
export function readMon(operands: Uint8Array): MonOperands {
  const side = readField({ enum: SIDE }, operands, MON_OP_OFFSET.side, 'mon side') as Side
  const slot = readField('slot', operands, MON_OP_OFFSET.slot, 'mon slot') as number
  return { side, slot, mon: readMonRecord(operands.subarray(MON_OP_OFFSET.mon), 'mon') }
}
