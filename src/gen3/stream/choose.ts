// CHOOSE (#191): the menu of one near battler for the player, as a model and as its 31 bytes, both
// ways. Its operands hold four move places and six rows, which LAYOUT's flat fields cannot carry,
// so CHOOSE has a codec of its own, as PRINT has. Every value the ROM's validator refuses
// (ValidateChoose, replay_stream_check.c) is a Gen3Error here too.
import { Gen3Error } from '../errors'
import counts from '../tables/counts.json'
import { fieldBytes, type Kind, readField } from './fields'
import {
  CHOOSE,
  CHOOSE_MOVE_OFFSET,
  CHOOSE_OFFSET,
  GIMMICK,
  OP_SIZE,
  POSITION,
  STREAM,
} from './format'
import { below, TYPE_KIND } from './instructions'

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

/** A move place: a move of the expansion and its PP, or move 0 (MOVE_NONE) with none. */
export interface ChooseMove {
  readonly move: number
  readonly pp: number
  readonly maxPp: number
}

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
  /** B leaves the right place's first menu for the left place: the menu ends as `back`. The list of
   * a revival refuses B either way. */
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

/** A move place's fields, each at its offset inside the place. */
const PLACE: readonly Field[] = [
  ['move', below(counts.MOVES_COUNT_ALL), CHOOSE_MOVE_OFFSET.move],
  ['pp', 'u8', CHOOSE_MOVE_OFFSET.pp],
  ['maxPp', 'u8', CHOOSE_MOVE_OFFSET.maxPp],
]

const placeAt = (place: number) => CHOOSE_OFFSET.moves + place * CHOOSE.moveSize

/** A place's field in a refusal: `choose move 2` for the second move, `choose move 2 pp`. */
const placeLabel = (place: number, name: string) =>
  `choose move ${String(place + 1)}${name === 'move' ? '' : ` ${name}`}`

export function chooseBytes(choose: ChooseOperands): number[] {
  const bytes = new Uint8Array(OP_SIZE.choose)
  const values = choose as unknown as Readonly<Record<string, unknown>>
  for (const [name, kind, at] of FIELDS)
    bytes.set(fieldBytes(kind, values[name], `choose ${name}`), at)
  if (choose.moves.length !== CHOOSE.moveCount) {
    const count = String(choose.moves.length)
    throw new Gen3Error(`choose has ${count} move places, not ${String(CHOOSE.moveCount)}`)
  }
  choose.moves.forEach((move, place) => {
    const fields = move as unknown as Readonly<Record<string, unknown>>
    for (const [name, kind, at] of PLACE) {
      bytes.set(fieldBytes(kind, fields[name], placeLabel(place, name)), placeAt(place) + at)
    }
  })
  checkChoose(choose)
  bytes.set(choose.order, CHOOSE_OFFSET.order)
  return [...bytes]
}

/** CHOOSE's operands, whose size the caller has checked. */
export function readChoose(operands: Uint8Array): ChooseOperands {
  const values: Record<string, unknown> = {}
  for (const [name, kind, at] of FIELDS)
    values[name] = readField(kind, operands, at, `choose ${name}`)
  const moves = Array.from({ length: CHOOSE.moveCount }, (_, place) => {
    const move: Record<string, unknown> = {}
    for (const [name, kind, at] of PLACE) {
      move[name] = readField(kind, operands, placeAt(place) + at, placeLabel(place, name))
    }
    return move as unknown as ChooseMove
  })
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

// What the field ranges leave to check: the gimmick, the way back, the order, the PP and the empty
// places.
function checkChoose(choose: ChooseOperands): void {
  const { menu, moves, order, position, back } = choose
  checkGimmick(choose)
  if (back && position === 'near') {
    throw new Gen3Error('choose back stands at the near left, which has none before it')
  }
  const isSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < STREAM.partySize
  if (
    order.length !== STREAM.partySize ||
    !order.every(isSlot) ||
    new Set(order).size !== order.length
  ) {
    throw new Gen3Error(`choose order ${order.join(', ')} is no order of the six party slots`)
  }
  moves.forEach(({ move, pp, maxPp }, place) => {
    const label = `choose move ${String(place + 1)}`
    if (pp > maxPp) throw new Gen3Error(`${label} has ${String(pp)} PP, above its ${String(maxPp)}`)
    if (move === 0 && maxPp !== 0) throw new Gen3Error(`${label} is empty and has PP`)
    if (move !== 0 && moves[place - 1]?.move === 0) {
      throw new Gen3Error(`${label} follows an empty place`)
    }
  })
  if (menu === 'turn' && moves[0]?.move === 0) throw new Gen3Error('choose menu turn has no move')
}
