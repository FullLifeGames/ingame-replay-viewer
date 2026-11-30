// The moves that pokebw2's handlers name at its pin (#142), by their constants: the moves
// sMoveEventAddTable gives a handler, the moves whose type a handler sets in battle, and the moves
// HandlerStickyHoldNoEffect takes out. Each reader takes its moves by shape and throws on a source
// that holds none. The errors name the function and the shape the reader expected, never the C
// they met; the readers return names alone, so they show no number of pokebw2.
import { bodyOf, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText } from './gen5-bw2-flow.ts'

export const MOVE_TABLE = 'sMoveEventAddTable'

/** The entries `{ first, second }` of the array `name` in `code`, or none without the array. */
function pairsOf(code: string, name: string): [string, string][] | undefined {
  const table = new RegExp(`\\b${name}\\[\\]\\s*=\\s*\\{([^;]*)\\};`).exec(code)
  if (table === null) return undefined
  return [...(table[1] ?? '').matchAll(/\{\s*(\w+)\s*,\s*(\w+)\s*\}/g)].map(
    ([, first = '', second = '']) => [first, second],
  )
}

/** The entries of sMoveEventAddTable, `[move, adder]` in the table's order. */
function moveTable(code: string): [string, string][] {
  const moves = pairsOf(code, MOVE_TABLE)
  if (moves === undefined) throw bw2Error(`no table ${MOVE_TABLE}[] = { ... } in the source`)
  return moves
}

const ADDER = /\*(\w+)\(u32 \*priority\)\s*\{\s*\*priority = [^;]+;\s*return (\w+);\s*\}/g

/** The adders of `code` that return a handler table holding one of `handlers`. */
function addersOf(code: string, handlers: readonly string[]): string[] {
  const tables = [...code.matchAll(/\bBattleEventHandlerEntry\s+(\w+)\[\]\s*=/g)]
    .map(([, table = '']) => table)
    .filter((table) => pairsOf(code, table)?.some(([, held]) => handlers.includes(held)) === true)
  return [...code.matchAll(ADDER)]
    .filter(([, , table = '']) => tables.includes(table))
    .map(([, adder = '']) => adder)
}

/** The moves of sMoveEventAddTable whose adder returns a handler table that holds `handler`, in
 * the table's order; `code` holds no comments. */
export function movesServed(code: string, handler: string): string[] {
  const adders = addersOf(code, [handler])
  return moveTable(code)
    .filter(([, adder]) => adders.includes(adder))
    .map(([move]) => move)
}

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
    if (movesServed(code, handler).length === 0) {
      throw bw2Error(`${handler} rewrites ${MOVE_TYPE} for no move of ${MOVE_TABLE}`)
    }
  }
  const adders = addersOf(code, typing)
  return moveTable(code)
    .filter(([, adder]) => adders.includes(adder))
    .map(([move]) => move)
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
