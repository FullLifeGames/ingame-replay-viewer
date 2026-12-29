// The party slots of the near side in a live battle (#251). The battle script names a team member
// by its index at Team Preview, and a format may bring part of the team, such as VGC's four of six.
// The game counts its party up to the first empty slot, so the near party holds the brought Pokémon
// without holes, in ascending team index. With the whole team, slot and index are the same.
//
// With no Team Preview (#258) the log names a member once it comes in, so its team index grows with
// the log. The first request lists the whole party: a member's row there is its slot for the whole
// battle, and `placesOf` finds each one in the log by its name.
import { followOrder } from '../live/party'
import type { BattleScript } from '../script/events'
import type { TeamMember } from '../script/types'
import { Gen3Error } from './errors'
import { type FixedOp, type Instruction, LAYOUT } from './stream/instructions'
import type { BattlerPosition } from './stream/format'
import { sideOf } from './stream/format'

/** The team index of each near party slot, from the order of the request's list. */
export const broughtOf = (order: readonly number[]): number[] => order.toSorted((a, b) => a - b)

/** A member of the near party as the first request lists it, in a battle with no Team Preview. */
export interface NearMember {
  /** Its name in the log: `Member.ident` of `live/truth.ts`, which no other member has. */
  readonly ident: string
  /** The Pokémon as the game shows it. */
  readonly mon: TeamMember
  /** Its maximum HP at the start. */
  readonly maxHp: number
}

/** Where the near party stands in the team of a battle script. */
interface NearPlaces {
  /** The team index at each row of the first request's list: the follower's first order. */
  readonly order: readonly number[]
  /** The team index of each near party slot, as the game holds the party. */
  readonly brought: readonly number[]
  /** The maximum HP of each near team member at the start, by team index. */
  readonly nearMaxHp: readonly number[]
}

/** The places of the near party as a start fixes them, in the team of its own script. */
export interface NearStart extends NearPlaces {
  /** The party by slot where no Team Preview lists the team: the places then go with each script,
   * and `placesOf` gives them. */
  readonly members?: readonly NearMember[]
}

/** A battle script whose near team holds the whole party, and the party's places in it. */
interface Placed {
  readonly script: BattleScript
  readonly places: NearPlaces
}

/** `script` with each of `members`, first the ones the log shows, then the others by slot. Throws by
 * name on a Pokémon of the log that is none of them. */
export function withMembers(members: readonly NearMember[], script: BattleScript): Placed {
  const shown = script.teams.near.map(({ name }) => {
    const member = members.find(({ ident }) => ident === name)
    if (member === undefined) throw new Gen3Error(`the request lists no ${name}`)
    return member
  })
  const team = [...shown, ...members.filter((member) => !shown.includes(member))]
  const brought = members.map((member) => team.indexOf(member))
  const teams = { ...script.teams, near: team.map(({ mon }) => mon) }
  const nearMaxHp = team.map(({ maxHp }) => maxHp)
  return { script: { ...script, teams }, places: { order: brought, brought, nearMaxHp } }
}

/** `script` with the whole near party of `start`, and the party's places in it. */
export const placesOf = (start: NearStart, script: BattleScript): Placed =>
  start.members === undefined ? { script, places: start } : withMembers(start.members, script)

/** The party slot of the near team member `index`. */
export function slotOf(brought: readonly number[], index: number): number {
  const slot = brought.indexOf(index)
  if (slot === -1) throw new Gen3Error(`the request brings no team member ${String(index)}`)
  return slot
}

/** At each row of the newest request's list, the team index and the party slot. */
export function rowsOf(start: NearStart, script: BattleScript) {
  const { places } = placesOf(start, script)
  const indexes = followOrder(places.order, script.events, 'near')
  return { indexes, order: indexes.map((index) => slotOf(places.brought, index)) }
}

/** `instruction` with each party slot of the near side, as LAYOUT marks it, in the map's. */
function inSlot(instruction: Instruction, brought: readonly number[]): Instruction {
  const { op } = instruction
  // MON and SET come from the page with the game's slots already.
  if (op === 'print' || op === 'choose' || op === 'mon' || op === 'set') return instruction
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
