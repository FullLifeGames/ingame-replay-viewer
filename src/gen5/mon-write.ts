// A write into the battle's copy of a Pokémon (#241, #269): one member of a BattleMon or of its
// move slots, by its name through the generated layout, as whole bytes or as the bits it has in a
// byte it shares. Pure: the layouts come in from build/gen5/bw2.json.
import { fieldOf } from './battle-mons.ts'
import { bitsWrite } from './bits-write.ts'
import type { StructLayout } from './bw2-numbers.ts'
import { littleEndian, type MemoryWrite } from './ram-write.ts'

/** The write of `value` into `field` of the struct at `address`; throws by name on a member that
 * the layout lacks and on a value that does not fit. */
export function monWrite(
  layout: StructLayout,
  address: number,
  field: string,
  value: number,
): MemoryWrite {
  const at = fieldOf(layout, field, 'BattleMon')
  if (at.bits !== undefined) {
    return bitsWrite(field, { address: address + at.offset, hops: [] }, at, value)
  }
  const bytes = littleEndian(value, at.size, field)
  return { kind: 'bytes', field, address: address + at.offset, bytes }
}
