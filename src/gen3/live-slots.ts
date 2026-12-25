// The party slots of the near side in a live battle (#251). The battle script names a team member
// by its index at Team Preview, and a format may bring part of the team, such as VGC's four of six.
// The game counts its party up to the first empty slot, so the near party holds the brought Pokémon
// without holes, in ascending team index. With the whole team, slot and index are the same.
import { Gen3Error } from './errors'
import { type FixedOp, type Instruction, LAYOUT } from './stream/instructions'
import type { BattlerPosition } from './stream/format'
import { sideOf } from './stream/format'

/** The team index of each near party slot, from the order of the request's list. */
export const broughtOf = (order: readonly number[]): number[] => order.toSorted((a, b) => a - b)

/** The party slot of the near team member `index`. */
export function slotOf(brought: readonly number[], index: number): number {
  const slot = brought.indexOf(index)
  if (slot === -1) throw new Gen3Error(`the request brings no team member ${String(index)}`)
  return slot
}

/** `instruction` with each party slot of the near side, as LAYOUT marks it, in the map's. */
function inSlot(instruction: Instruction, brought: readonly number[]): Instruction {
  const { op } = instruction
  if (op === 'print' || op === 'choose') return instruction
  const fields = LAYOUT[op satisfies FixedOp] as readonly (readonly [string, unknown])[]
  const values = instruction as unknown as Record<string, unknown>
  const slots = fields.filter(([, kind]) => kind === 'slot')
  if (slots.length === 0 || sideOf(values.side as BattlerPosition) !== 'near') return instruction
  const mapped = slots.map(([name]) => [name, slotOf(brought, values[name] as number)] as const)
  return { ...instruction, ...Object.fromEntries(mapped) }
}

/** The translation's instructions with the near side's team indexes as its party slots. */
export function inSlots(
  instructions: readonly Instruction[],
  brought: readonly number[],
): readonly Instruction[] {
  if (brought.every((index, slot) => index === slot)) return instructions
  return instructions.map((instruction) => inSlot(instruction, brought))
}
