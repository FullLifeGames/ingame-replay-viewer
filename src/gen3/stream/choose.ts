// CHOOSE (#191): the menu of one near battler for the player, as a model and as its 31 bytes, both
// ways. Its operands hold four move places and six rows, which LAYOUT's flat fields cannot carry,
// so CHOOSE has a codec of its own, as PRINT has. Every value the ROM's validator refuses
// (ValidateChoose, replay_stream_check.c) is a Gen3Error here too.
import { Gen3Error } from '../errors'
import counts from '../tables/counts.json'
import { fieldBytes, type Kind, readField } from './fields'
import { CHOOSE, CHOOSE_OFFSET, GIMMICK, OP_SIZE, POSITION, STREAM } from './format'
import { TYPE_KIND } from './instructions'
import { type MovePlace, movesBytes, readMoves } from './moves'

/** A turn's menu without a gimmick, and every list. */
export const NO_GIMMICK = { gimmick: 'none', gimmickValue: 0, gigantamax: false } as const

/** No other place has picked a switch. */
export const NO_SLOT = CHOOSE.takenNone

/** The near positions, the ones a menu opens for. */
const NEAR = { near: POSITION.near, nearRight: POSITION.nearRight } as const

const MENU = {
  turn: CHOOSE.menuTurn,
  switch: CHOOSE.menuSwitch,
  revive: CHOOSE.menuRevive,
} as const

export type ChooseMove = MovePlace

export interface ChooseOperands {
  /** `turn` opens the action menu first, `switch` the party list at once, and
   * `revive` the list of Revival Blessing, which takes a fainted Pokémon alone (#231). */
  readonly menu: keyof typeof MENU
  /** Four places: the moves first, then the empty ones. A turn's CHOOSE holds a move. */
  readonly moves: readonly ChooseMove[]
  /** What START switches on in the turn's move menu (#252). */
  readonly gimmick: keyof typeof GIMMICK
  /** Tera's `TYPE_*` of the game, a Z-Move's crystal as the expansion's item, else 0. */
  readonly gimmickValue: number
  /** The Pokémon's Dynamax is a Gigantamax: a menu that shows Max Moves names its G-Max Move. */
  readonly gigantamax: boolean
  /** The list refuses a switch, as the game's list does for a trapped mon. */
  readonly trapped: boolean
  /** The party slot that each row of the list shows, row 0 first: an order of the six slots. */
  readonly order: readonly number[]
  /** The place the menu asks (#251): a double asks each near Pokémon with a CHOOSE of its own. */
  readonly position: keyof typeof NEAR
  /** The party slot the other place picked for a switch, which the list refuses, or NO_SLOT. */
  readonly taken: number
  /** B leaves the right place's first menu for the left place: the menu ends as `back`. In the left
   * place's list for a switch it leaves that place empty for the right one (#261). The list of a
   * revival refuses B either way. */
  readonly back: boolean
}

type Field = readonly [name: string, kind: Kind, at: number]

const FIELDS: readonly Field[] = [
  ['menu', { enum: MENU }, CHOOSE_OFFSET.menu],
  ['gimmick', { enum: GIMMICK }, CHOOSE_OFFSET.gimmick],
  ['trapped', 'bool', CHOOSE_OFFSET.trapped],
  ['position', { enum: NEAR }, CHOOSE_OFFSET.position],
  ['taken', { bytes: 1, min: 0, max: NO_SLOT }, CHOOSE_OFFSET.taken],
  ['back', 'bool', CHOOSE_OFFSET.back],
  ['gimmickValue', 'u16', CHOOSE_OFFSET.gimmickValue],
  ['gigantamax', 'bool', CHOOSE_OFFSET.gigantamax],
]

export function chooseBytes(choose: ChooseOperands): number[] {
  const bytes = new Uint8Array(OP_SIZE.choose)
  const values = choose as unknown as Readonly<Record<string, unknown>>
  for (const [name, kind, at] of FIELDS)
    bytes.set(fieldBytes(kind, values[name], `choose ${name}`), at)
  bytes.set(movesBytes(choose.moves, 'choose'), CHOOSE_OFFSET.moves)
  checkChoose(choose)
  bytes.set(choose.order, CHOOSE_OFFSET.order)
  return [...bytes]
}

/** CHOOSE's operands, whose size the caller has checked. */
export function readChoose(operands: Uint8Array): ChooseOperands {
  const values: Record<string, unknown> = {}
  for (const [name, kind, at] of FIELDS)
    values[name] = readField(kind, operands, at, `choose ${name}`)
  const moves = readMoves(operands.subarray(CHOOSE_OFFSET.moves), 'choose')
  const rows = operands.subarray(CHOOSE_OFFSET.order, CHOOSE_OFFSET.order + STREAM.partySize)
  const choose = { ...values, moves, order: [...rows] } as unknown as ChooseOperands
  checkChoose(choose)
  return choose
}

/** The last value of a gimmick that takes one, from 1 on. */
const LAST_VALUE: { readonly [K in keyof typeof GIMMICK]?: number } = {
  zMove: counts.ITEMS_COUNT - 1,
  tera: TYPE_KIND.max,
}

/** A value fits its gimmick, and a list offers none. */
function checkGimmick({ menu, gimmick, gimmickValue, gigantamax }: ChooseOperands): void {
  if (menu !== 'turn' && (gimmick !== 'none' || gigantamax)) {
    throw new Gen3Error(`choose menu ${menu} opens a list, which offers no gimmick`)
  }
  const last = LAST_VALUE[gimmick]
  if (last === undefined ? gimmickValue === 0 : gimmickValue > 0 && gimmickValue <= last) return
  const takes = last === undefined ? '0' : `1 to ${String(last)}`
  const value = String(gimmickValue)
  throw new Gen3Error(`choose gimmickValue ${value} does not fit ${gimmick}, which takes ${takes}`)
}

// What the field ranges leave to check: the gimmick, the way back and the order.
function checkChoose(choose: ChooseOperands): void {
  const { menu, moves, order, position, back } = choose
  checkGimmick(choose)
  if (back && position === 'near' && menu !== 'switch') {
    throw new Gen3Error(
      "choose back stands at the near left, where only a switch's list may have it",
    )
  }
  const isSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < STREAM.partySize
  if (
    order.length !== STREAM.partySize ||
    !order.every(isSlot) ||
    new Set(order).size !== order.length
  ) {
    throw new Gen3Error(`choose order ${order.join(', ')} is no order of the six party slots`)
  }
  if (menu === 'turn' && moves[0]?.move === 0) throw new Gen3Error('choose menu turn has no move')
}
