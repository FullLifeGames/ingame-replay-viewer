// The order rules of the instruction stream (#18, #146), as format.ts states them and the ROM's
// validator holds them (ValidateOrder, replay_stream_check.c), and the positions a single has. The
// encoder and the decoder both check them here. ORDER's masks say which ops and anims the rules
// cover; LAYOUT says which of an op's operands name a position.
import type { Side } from '../../script/types'
import { Gen3Error } from '../errors'
import type { ChooseOperands } from './choose'
import type { Kind } from './fields'
import { ANIM, type BattlerPosition, OP, type Op, ORDER, POSITION, sideOf } from './format'
import { type FixedOp, type Instruction, LAYOUT, type Stream, TARGET } from './instructions'
import type { MonOperands } from './mon'

/**
 * Where a position's battler is: none sent out yet, one in its ball until its partner's SEND_OUT
 * throws for both, one out, or gone by WITHDRAW or FAINT. A single lacks its right positions.
 */
type Presence = 'none' | 'inBall' | 'out' | 'withdrawn' | 'fainted' | 'lacking'

type Presences = Record<BattlerPosition, Presence>

const hasLeft = (presence: Presence): boolean => presence === 'withdrawn' || presence === 'fainted'

/** The right position of each side: the partner of its left one. */
export const RIGHT_OF = { near: 'nearRight', far: 'farRight' } as const

/** A position in words (GLOSSARY "Position"): near and far are the left ones. */
export const POSITION_WORDS: Readonly<Record<BattlerPosition, string>> = {
  near: 'near left',
  far: 'far left',
  nearRight: 'near right',
  farRight: 'far right',
}

/** An op by its name in `replay_stream.h`, after `REPLAY_OP_`: `sendOut` as SEND_OUT. */
const opName = (op: Op): string => op.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()

/** The instruction at index `at` of the stream, counted from 1, with its op: a refusal's start. */
export const instructionAt = (at: number, op: Op): string =>
  `the stream's instruction ${String(at + 1)}, ${opName(op)},`

/**
 * The names whose bit is set in `mask`, by their number. A number from 32 on has no bit: JavaScript
 * would shift by it modulo 32 and read another's (#146, D6).
 */
export function namesIn<K extends string>(
  numbers: Readonly<Record<K, number>>,
  mask: number,
): Set<K> {
  const set = (name: K) => numbers[name] < 32 && ((mask >>> numbers[name]) & 1) === 1
  return new Set((Object.keys(numbers) as K[]).filter(set))
}

const ON_FIELD_OPS: ReadonlySet<Op> = namesIn(OP, ORDER.onFieldOps)
const FREE_ANIMS: ReadonlySet<keyof typeof ANIM> = namesIn(ANIM, ORDER.freeAnims)

const namesPosition = (kind: Kind) =>
  typeof kind === 'object' && 'enum' in kind && kind.enum === POSITION

/** An operand that names a position, and whether it is MOVE's target (rule 4). */
interface PositionOperand {
  readonly name: string
  readonly target: boolean
}

/** The operands of each op that name a position, in byte order. */
const POSITION_OPERANDS: ReadonlyMap<Op, readonly PositionOperand[]> = new Map(
  (Object.keys(LAYOUT) as FixedOp[]).map((op) => {
    const fields: readonly (readonly [string, Kind])[] = LAYOUT[op]
    const named = fields.filter(([, kind]) => namesPosition(kind))
    return [op, named.map(([name, kind]) => ({ name, target: kind === TARGET }))] as const
  }),
)

/** The positions that `instruction` names, in byte order, each with whether it is a target. */
function placesOf(instruction: Instruction): { at: BattlerPosition; target: boolean }[] {
  const operands = instruction as unknown as Readonly<Record<string, BattlerPosition>>
  const named = POSITION_OPERANDS.get(instruction.op) ?? []
  return named.map(({ name, target }) => ({ at: operands[name] as BattlerPosition, target }))
}

/** The positions that `instruction` names, in byte order. */
const positionsOf = (instruction: Instruction): BattlerPosition[] =>
  placesOf(instruction).map(({ at }) => at)

type Checked = Pick<Stream, 'battleType' | 'live' | 'instructions'>

export function checkOrder({ battleType, live, instructions }: Checked): void {
  const right = battleType === 'double' ? 'none' : 'lacking'
  const presences: Presences = { near: 'none', far: 'none', nearRight: right, farRight: right }
  const introduced = instructions[0]?.op === 'intro'
  const shown = new Set<string>()
  instructions.forEach((instruction, at) => {
    const where = instructionAt(at, instruction.op)
    if (instruction.op === 'intro' && at !== 0) {
      throw new Gen3Error(`${where} is not the first instruction`)
    }
    if (instruction.op === 'sendOut' && !introduced) {
      throw new Gen3Error(`${where} comes before INTRO`)
    }
    if (battleType === 'single') refuseRight(instruction, where)
    if (instruction.op === 'together') {
      checkTogether(instructions.slice(at + 1, at + 1 + instruction.count), where)
    }
    if (instruction.op === 'printWait') checkPrintWait(instructions[at + 1], where)
    if (instruction.op === 'disguise') checkDisguise(instruction, instructions[at + 1], where)
    if (instruction.op === 'mon') checkArrival(instruction, shown, { live, where })
    checkPartEnd(instruction, live, where)
    noteShown(instruction, shown)
    checkPresence(instruction, where, presences)
  })
}

// Rule 5: the ops a TOGETHER plays. END, CHOOSE and PART_END, which end what a stream holds
// (rule 9), are neither HIT nor HP, so none lies past the end.
function checkTogether(group: readonly Instruction[], where: string): void {
  if (group.length < 2) {
    const instructions = group.length === 1 ? 'instruction' : 'instructions'
    throw new Gen3Error(`${where} groups ${String(group.length)} ${instructions}, not two or more`)
  }
  const ops = [...new Set(group.map(({ op }) => op))]
  if (ops.length > 1 || !(ops[0] === 'hit' || ops[0] === 'hp')) {
    const held = ops.map(opName).join(' and ')
    throw new Gen3Error(`${where} holds ${held}, not HITs alone or HPs alone`)
  }
  const positions = group.flatMap(positionsOf)
  const again = positions.find((position, at) => positions.indexOf(position) !== at)
  if (again !== undefined) refuse(where, again, 'which it has named before')
}

// Rule 7: PRINT_WAIT sets the wait of the PRINT right after it. Rule 9 puts an op after it.
function checkPrintWait(next: Instruction | undefined, where: string): void {
  const op = next?.op ?? 'end'
  if (op !== 'print')
    throw new Gen3Error(`${where} stands before ${opName(op)}, not before a PRINT`)
}

// Rule 12 (#265): PART_END waits for a part, which a replay has none of.
function checkPartEnd({ op }: Instruction, live: boolean | undefined, where: string): void {
  if (op !== 'partEnd' || live === true) return
  throw new Gen3Error(`${where} stands in a replay, and PART_END is for a live stream alone`)
}

const slotKey = (side: Side, slot: number): string => `${side} ${String(slot)}`

/** The party slots that an op brought to the field, for rule 10. */
function noteShown(instruction: Instruction, shown: Set<string>): void {
  const { op } = instruction
  if (op !== 'sendOut' && op !== 'switchIn' && op !== 'illusionOff') return
  shown.add(slotKey(sideOf(instruction.side), instruction.slot))
}

// Rule 10 (#258): MON is a live stream's, for a slot that nothing on the field came from yet.
function checkArrival(
  { side, slot }: MonOperands,
  shown: ReadonlySet<string>,
  { live, where }: { readonly live: boolean | undefined; readonly where: string },
): void {
  if (live !== true) {
    throw new Gen3Error(`${where} stands in a replay, and MON is for a live stream alone`)
  }
  if (!shown.has(slotKey(side, slot))) return
  const named = `slot ${String(slot + 1)} of the ${side} party`
  throw new Gen3Error(`${where} names ${named}, which was on the field already`)
}

// Rule 11 (#258): DISGUISE is for the entry right after it, of a near position and of another slot.
function checkDisguise(
  { side, slot }: Extract<Instruction, { op: 'disguise' }>,
  next: Instruction | undefined,
  where: string,
): void {
  if (sideOf(side) !== 'near') {
    const why = "and the far side's disguise is its copied slot's entry"
    throw new Gen3Error(`${where} names the ${POSITION_WORDS[side]} position, ${why}`)
  }
  if ((next?.op !== 'sendOut' && next?.op !== 'switchIn') || next.side !== side) {
    const found = opName(next?.op ?? 'end')
    const wanted = 'the SEND_OUT or SWITCH_IN of its position'
    throw new Gen3Error(`${where} stands before ${found}, not before ${wanted}`)
  }
  if (next.slot === slot) {
    throw new Gen3Error(`${where} names the slot of the Pokémon that comes in`)
  }
}

// A single's battlers stand at the left positions, which share their sides' names.
function refuseRight(instruction: Instruction, where: string): void {
  for (const position of positionsOf(instruction)) {
    if (position !== sideOf(position)) refuse(where, position, 'which a single lacks')
  }
}

function checkPresence(instruction: Instruction, where: string, presences: Presences): void {
  if (instruction.op === 'choose') {
    checkChoose(instruction, where, presences)
  } else if (instruction.op === 'sendOut' || instruction.op === 'switchIn') {
    enter(instruction.op, instruction.side, where, presences)
  } else if (ON_FIELD_OPS.has(instruction.op)) {
    if (instruction.op === 'anim' && FREE_ANIMS.has(instruction.anim)) return
    checkOnField(instruction, where, presences)
  }
}

// Rule 8 (#191): a menu for the battler of a near position (#251), and a single lacks the right one.
// A turn's needs the battler out, and so does a revival's list, whose move that battler uses (#231);
// a switch's list comes for one out (U-turn) or gone by WITHDRAW or FAINT.
const OPENS: Readonly<Record<ChooseOperands['menu'], string>> = {
  turn: 'the action menu',
  switch: 'the party list',
  revive: "the revival's list",
}

type Menu = Pick<ChooseOperands, 'menu' | 'position'>

function checkChoose({ menu, position }: Menu, where: string, presences: Presences): void {
  const presence = presences[position]
  if (presence === 'lacking') refuse(where, position, 'which a single lacks')
  if (presence === 'out' || (menu === 'switch' && hasLeft(presence))) return
  const place = POSITION_WORDS[position]
  throw new Gen3Error(`${where} opens ${OPENS[menu]} where no Pokémon is out at the ${place}`)
}

// Rule 4: every position the op names has its battler out; WITHDRAW and FAINT take it off. MOVE's
// target may also name a position whose battler left and that has had none since (#146), and a
// FORM_CHANGE that draws nothing one whose battler fainted (#271).
function mayName(instruction: Instruction, target: boolean, presence: Presence): boolean {
  if (presence === 'out') return true
  if (target) return hasLeft(presence)
  const silent = instruction.op === 'formChange' && instruction.look === 'none'
  return silent && presence === 'fainted'
}

function checkOnField(instruction: Instruction, where: string, presences: Presences): void {
  for (const { at, target } of placesOf(instruction)) {
    if (mayName(instruction, target, presences[at])) continue
    refuse(where, at, target ? 'where no Pokémon has been out yet' : 'where no Pokémon is out')
  }
  if (instruction.op === 'withdraw') presences[instruction.side] = 'withdrawn'
  if (instruction.op === 'faint') presences[instruction.side] = 'fainted'
}

// SEND_OUT puts a position's first battler out, SWITCH_IN the next one after WITHDRAW or FAINT.
function enter(
  op: 'sendOut' | 'switchIn',
  at: BattlerPosition,
  where: string,
  presences: Presences,
): void {
  const presence = presences[at]
  if (op === 'sendOut' && presence !== 'none')
    refuse(where, at, 'where a Pokémon has been out before')
  if (op === 'switchIn' && presence === 'out') refuse(where, at, 'where a Pokémon is still out')
  if (op === 'switchIn' && !hasLeft(presence))
    refuse(where, at, 'where no Pokémon has been out yet')
  presences[at] = op === 'sendOut' ? sentOut(at, where, presences) : 'out'
}

// Rule 2 in a double: one throw, of the left SEND_OUT, brings both of a side's battlers out.
function sentOut(at: BattlerPosition, where: string, presences: Presences): Presence {
  const side = sideOf(at)
  if (at !== side) return 'inBall'
  const partner = RIGHT_OF[side]
  if (presences[partner] === 'none')
    refuse(where, at, 'whose partner on the right has had no SEND_OUT yet')
  if (presences[partner] === 'inBall') presences[partner] = 'out'
  return 'out'
}

function refuse(where: string, position: BattlerPosition, why: string): never {
  throw new Gen3Error(`${where} names the ${POSITION_WORDS[position]} position, ${why}`)
}
