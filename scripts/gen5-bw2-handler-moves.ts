// What pokebw2's handlers name at its pin (#142), by the constants: the moves, abilities and items
// that an event table, such as sMoveEventAddTable, gives a handler (#158), the moves whose type a
// handler sets in battle, and the moves HandlerStickyHoldNoEffect takes out. Each reader takes its
// moves by shape and throws on a source that holds none. The errors name the function and the shape
// the reader expected, never the C they met; the readers return names alone, so they show no number
// of pokebw2.
import { bodyOf, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText } from './gen5-bw2-flow.ts'

/** The tables that give a move, an ability or an item the adder of its handlers. */
export const MOVE_TABLE = 'sMoveEventAddTable'
export const ABILITY_TABLE = 'sAbilityEventAddTable'
export const ITEM_TABLE = 'sItemEventAddTable'
export type EventTable = typeof MOVE_TABLE | typeof ABILITY_TABLE | typeof ITEM_TABLE

/** The entries `{ first, second }` of the array `name` in `code`, or none without the array. */
function pairsOf(code: string, name: string): [string, string][] | undefined {
  const table = new RegExp(`\\b${name}\\[\\]\\s*=\\s*\\{([^;]*)\\};`).exec(code)
  if (table === null) return undefined
  return [...(table[1] ?? '').matchAll(/\{\s*(\w+)\s*,\s*(\w+)\s*\}/g)].map(
    ([, first = '', second = '']) => [first, second],
  )
}

/** The constants of `table` whose adder is one of `adders`, in the table's order. */
function addedBy(code: string, table: EventTable, adders: readonly string[]): string[] {
  const entries = pairsOf(code, table)
  if (entries === undefined) throw bw2Error(`no table ${table}[] = { ... } in the source`)
  return entries.filter(([, adder]) => adders.includes(adder)).map(([constant]) => constant)
}

/** An adder: it writes its count of handlers to its one parameter and returns their table. */
const ADDER = /\*(\w+)\(u32 \*(\w+)\)\s*\{\s*\*\2 = [^;]+;\s*return (\w+);\s*\}/g

/** The adders of `code` that return a handler table holding one of `handlers`. */
function addersOf(code: string, handlers: readonly string[]): string[] {
  const tables = [...code.matchAll(/\bBattleEventHandlerEntry\s+(\w+)\[\]\s*=/g)]
    .map(([, table = '']) => table)
    .filter((table) => pairsOf(code, table)?.some(([, held]) => handlers.includes(held)) === true)
  return [...code.matchAll(ADDER)]
    .filter(([, , , table = '']) => tables.includes(table))
    .map(([, adder = '']) => adder)
}

/** The constants of `table` whose adder returns a handler table that holds `handler`, in the
 * table's order; `code` holds no comments. */
export const servedBy = (code: string, table: EventTable, handler: string): string[] =>
  addedBy(code, table, addersOf(code, [handler]))

const GET_MOVE_PARAM = 'BTL_EVENT_GET_MOVE_PARAM'
const MOVE_TYPE = 'BTL_EVAR_MOVE_TYPE'
const REWRITES_TYPE = new RegExp(`\\bBattleEventVar_RewriteValue\\(\\s*${MOVE_TYPE}\\s*,`)

/** The moves whose type the server sets in battle, in sMoveEventAddTable's order: those of the
 * handlers at BTL_EVENT_GET_MOVE_PARAM whose body rewrites BTL_EVAR_MOVE_TYPE. A rewrite at
 * another event, such as the pledges' at BTL_EVENT_REWRITE_MOVE_TYPE, does not count. */
export function typedInBattle(movesC: string): string[] {
  const code = stripComments(movesC)
  const atParam = new RegExp(`\\{\\s*${GET_MOVE_PARAM}\\s*,\\s*(\\w+)\\s*\\}`, 'g')
  const handlers = [...new Set([...code.matchAll(atParam)].map(([, handler = '']) => handler))]
  const typing = handlers.filter((handler) => REWRITES_TYPE.test(bodyOf(code, ` ${handler}(`)))
  if (typing.length === 0) throw bw2Error(`no handler at ${GET_MOVE_PARAM} rewrites ${MOVE_TYPE}`)
  for (const handler of typing) {
    if (servedBy(code, MOVE_TABLE, handler).length === 0) {
      throw bw2Error(`${handler} rewrites ${MOVE_TYPE} for no move of ${MOVE_TABLE}`)
    }
  }
  return addedBy(code, MOVE_TABLE, addersOf(code, typing))
}

const STICKY_HOLD = 'HandlerStickyHoldNoEffect'

/** The moves HandlerStickyHoldNoEffect takes out at the no-effect check: the constants it
 * compares the used move (BTL_EVAR_MOVE) with, in its order. */
export function stickyHoldMoves(abilitiesC: string): string[] {
  const body = bodyText(abilitiesC, STICKY_HOLD)
  const used = /\b(\w+) = BattleEventVar_GetValue\(BTL_EVAR_MOVE\);/.exec(body)?.[1]
  const compared = new RegExp(`\\b${used ?? '(?!)'} == (MOVE_\\w+)`, 'g')
  const moves = [...body.matchAll(compared)].map(([, move = '']) => move)
  if (moves.length === 0) {
    throw bw2Error(`${STICKY_HOLD} compares BTL_EVAR_MOVE with no MOVE_* constant`)
  }
  return moves
}
