// The foes that the game's far table does not hold as Showdown shows them (#258): without Team
// Preview one the log had not shown at the start, and with it one whose forme (the preview writes
// `Urshifu-*`, #251), shininess (#252) or nickname the preview hid. A MON brings each such record
// into the game at the front of the part that shows the Pokémon first, so a foe never reaches the
// game before the log shows it.
import { sideOf } from './stream/format'
import type { Instruction, Party } from './stream/instructions'

/** The far slot that `instruction` brings to the field, or undefined. */
function farEntry(instruction: Instruction): number[] {
  const { op } = instruction
  if (op !== 'sendOut' && op !== 'switchIn' && op !== 'illusionOff') return []
  return sideOf(instruction.side) === 'far' ? [instruction.slot] : []
}

/** The far records of a part: the game's `table`, and the one the log so far gives, `shown`. */
export interface FarRecords {
  readonly table: Party
  readonly shown: Party
}

/**
 * The MONs of the part whose instructions are `next`, after those the game has of the
 * translation, `held`: one for
 * each foe that comes in for the first time with another record than the table's, or with none
 * there. A Pokémon that the game showed already stays as it is: a species that changes later is a
 * forme change or an Illusion, which instructions play.
 */
export function arrivals(
  { table, shown }: FarRecords,
  held: readonly Instruction[],
  next: readonly Instruction[],
): Instruction[] {
  const before = new Set(held.flatMap(farEntry))
  return [...new Set(next.flatMap(farEntry))].flatMap((slot): Instruction[] => {
    const mon = shown[slot]
    if (before.has(slot) || !mon || JSON.stringify(mon) === JSON.stringify(table[slot])) return []
    return [{ op: 'mon', side: 'far', slot, mon }]
  })
}
