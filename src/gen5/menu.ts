// The player's own menus in Black 2's battle (#175): a menu opens by an adapter command, the player
// picks in the game, and the client answers with one BattleAction. The server stays held, as a
// replay holds it (adapter.ts), so the page alone decides what plays after a pick. The client's
// answer lies behind `returnData` until the next command's writes clear it, so the page reads the
// pick first, and keeps where it pointed: the client's actions, by which the page finds the
// client's cmdLimitTime and closes a menu from outside. Pure: no Node, no DOM; every number comes
// from build/gen5/bw2.json.
import { commandWrites } from './adapter.ts'
import type { Gen5Fallback } from './backend/fallbacks.ts'
import { printedCommand, printedPages, type PrintNumbers } from './backend/printed.ts'
import { clientOf } from './backend/slots.ts'
import { battlePos } from './battle-mons.ts'
import type { ActionNumbers } from './bw2-action-numbers.ts'
import type {
  AdapterNumbers,
  BattleNumbers,
  BattleSetup,
  FieldLayout,
  StructLayout,
} from './bw2-numbers.ts'
import type { ReadRam } from './ram-check.ts'
import { littleEndian, type MemoryWrite } from './ram-write.ts'
import type { ServerCommand } from './server-cmd.ts'

/** A menu of the player's: a turn's action, the party list after a faint, or the party list in the
 * middle of a turn, as after U-turn. */
export type Menu = 'turn' | 'fainted' | 'midTurn'

/** The adapter command of each menu. The party list of a forced switch takes the battle positions
 * to fill, a byte each: one in a single, one or both of the player's in a double (#199). */
const COMMANDS: Readonly<Record<Menu, { command: string; forced: boolean }>> = {
  turn: { command: 'BTL_ACMD_SELECT_ACTION', forced: false },
  fainted: { command: 'BTL_ACMD_SELECT_CHANGE_FAINTED', forced: true },
  midTurn: { command: 'BTL_ACMD_SELECT_CHANGE_MID_TURN', forced: true },
}

/** What a menu's command and its answer are read from. */
export interface MenuNumbers extends AdapterNumbers {
  battle: Pick<BattleNumbers, 'single' | 'double' | 'posNone'>
  action: ActionNumbers
}

/** The battle positions of the player's `places`, counted from 0 on the player's left, in the
 * battle of `setup`. */
export const fillPositions = (setup: BattleSetup, places: readonly number[]): number[] =>
  places.map((place) => battlePos(setup, clientOf(setup, 'near'), place))

/** A menu to open, and for a party list the battle positions it fills (`fillPositions`). */
export interface MenuOrder {
  readonly menu: Menu
  readonly fill?: readonly number[] | undefined
}

/** The writes that open a menu for the near side, through the adapter at `adapter`. One turn's
 * menu asks for each of the player's Pokémon in turn; a party list asks for the positions of
 * `fill` alone, and throws by name without one. */
export function openMenu(
  numbers: Pick<MenuNumbers, keyof AdapterNumbers>,
  adapter: number,
  { menu, fill = [] }: MenuOrder,
): MemoryWrite[] {
  const { command, forced } = COMMANDS[menu]
  const value = numbers.adapterCommands[command]
  if (value === undefined) throw new Error(`bw2.json names no ${command}`)
  if (forced && fill.length === 0) throw new Error(`the party list ${menu} has no place to fill`)
  return commandWrites(numbers, adapter, value, Uint8Array.from(forced ? fill : []))
}

/** What the player picked: a move by its number, the party slot of a switch in the party order of
 * now, nothing, or another action such as the bag or a run, by its name in bw2.json. */
export type MenuPick =
  | { kind: 'move'; move: number }
  | { kind: 'switch'; slot: number }
  | { kind: 'none' }
  | { kind: 'other'; action?: string }

function fieldOf(layout: StructLayout, name: string): FieldLayout {
  const field = layout.fields[name]
  if (field === undefined) throw new Error(`bw2.json lays out no ${name}`)
  return field
}

/** The value of a whole field or a bit-field of the struct at `address`. */
function valueAt(read: ReadRam, address: number, layout: StructLayout, name: string): number {
  const field = fieldOf(layout, name)
  const whole = read(address + field.offset, field.size as 1 | 2 | 4)
  if (field.bits === undefined) return whole
  return Math.floor(whole / 2 ** (field.bit ?? 0)) % 2 ** field.bits
}

/** Where the answer of the adapter at `adapter` points, once `returned` reads 1 and before the
 * next command: the client's actions, or undefined for an answer of no size, whose pointer is
 * old. */
export function answerAt(
  numbers: Pick<MenuNumbers, 'adapter'>,
  adapter: number,
  read: ReadRam,
): number | undefined {
  if (valueAt(read, adapter, numbers.adapter, 'returnSize') === 0) return undefined
  return valueAt(read, adapter, numbers.adapter, 'returnData')
}

/** The player's pick behind the answer of the adapter at `adapter`, once `returned` reads 1 and
 * before the next command. An answer of no size leaves old bytes behind the pointer and is no
 * pick, and so is a switch the client marks `deplete`, which found nobody to send. */
export function readPick(
  numbers: Pick<MenuNumbers, 'adapter' | 'action'>,
  adapter: number,
  read: ReadRam,
): MenuPick {
  const { layouts, kinds } = numbers.action
  const action = answerAt(numbers, adapter, read)
  if (action === undefined) return { kind: 'none' }
  const kind = valueAt(read, action, layouts.bits, 'action')
  if (kind === kinds.BATTLE_ACTION_FIGHT) {
    return { kind: 'move', move: valueAt(read, action, layouts.bits, 'move') }
  }
  if (kind === kinds.BATTLE_ACTION_CHANGE) {
    if (valueAt(read, action, layouts.change, 'deplete') !== 0) return { kind: 'none' }
    return { kind: 'switch', slot: valueAt(read, action, layouts.change, 'slot') }
  }
  const name = Object.keys(kinds).find((one) => kinds[one] === kind)
  return name === undefined ? { kind: 'other' } : { kind: 'other', action: name }
}

/** A move's PP as Showdown's request gives them. */
interface MovePp {
  pp: number
  maxpp: number
}

/** The commands that set a move's PP and draw nothing: the client stops a subtraction at 0, so the
 * maximum empties the move whatever it holds, and the wanted PP follow. */
export function setPp(
  { monId, move }: { monId: number; move: number },
  { pp, maxpp }: MovePp,
): ServerCommand[] {
  const empty = { command: 'SC_OP_SUBTRACT_PP', args: [monId, move, maxpp] }
  return pp === 0 ? [empty] : [empty, { command: 'SC_OP_ADD_PP', args: [monId, move, pp] }]
}

/** The write of `value` into the cmdLimitTime of the client whose actions lie at `actions`. */
function limitWrite({ action }: Pick<MenuNumbers, 'action'>, actions: number, value: number) {
  const { before, size } = action.cmdLimitTime
  const field = 'cmdLimitTime'
  const write: MemoryWrite = {
    kind: 'bytes',
    field,
    address: actions - before,
    bytes: littleEndian(value, size, field),
  }
  return [write]
}

/** The write that closes the open menu as if its time ran out, at the client whose actions an
 * earlier answer pointed at: a cmdLimitTime not 0 over a timer that never ran. The game then
 * answers for the player, and the page leaves that answer unread. */
export const closeMenu = (numbers: Pick<MenuNumbers, 'action'>, actions: number) =>
  limitWrite(numbers, actions, 1)

/** The write that clears cmdLimitTime again once the game answered, or the next menu closes as
 * it opens. */
export const reopenable = (numbers: Pick<MenuNumbers, 'action'>, actions: number) =>
  limitWrite(numbers, actions, 0)

/** The blocks that print why a pick was refused, a page each over the carrier line, and the
 * fallbacks of the characters the font lacks. A refusal stands on no log line: errors name line
 * 0. */
export function refusalBlocks(
  numbers: PrintNumbers,
  reason: string,
): {
  blocks: { name: string; commands: ServerCommand[]; print: string }[]
  fallbacks: Gen5Fallback[]
} {
  const { pages, fallbacks } = printedPages(reason, 0, numbers)
  const blocks = pages.map((print, i) => ({
    name: `refused${String(i + 1)}`,
    commands: [printedCommand(numbers)],
    print,
  }))
  return { blocks, fallbacks }
}
